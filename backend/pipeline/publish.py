"""AI 데이터 한 게임분 → API 응답 파일 4개 (game, analysis, reviews, situations) + 추천용 집계.

입력
- ai_game: games.json의 객체 하나 (headline, description, collected_at, steam_score, aspect_summaries, stats_sample, situations)
- stats_rows: reviews_stats.json (통계 표본)
- situation_rows: reviews_situations.json (상황별 리뷰, + situations 필드)
- store: 백엔드가 Steam 상점에서 가져온 기본 정보 (name_ko … requirements)
- update: 주요 업데이트 공지 {"date", "title"} 또는 None (reference_update.pick_major_update)
- published_at: 반영 시각 (KST ISO 문자열)

통계(건수, 구간, 중앙값, 장점·주의, 리뷰 목록)는 stats_rows만 쓴다. situation_rows는 /situations에만 쓴다 (AI 명세 8장).
AI가 보낸 건수(aspect_summaries의 n·counts)가 직접 센 값과 다르면 ValueError로 멈춘다 (AI 명세 4장).
"""

from datetime import datetime

from backend.constants import AFTER_UPDATE, ASPECTS, KST, MIN_COUNT_FOR_TAGS, SITUATION_MAX_REVIEWS, SITUATIONS
from backend.pipeline.evidence import locate_all
from backend.pipeline.stats import (aspect_labels, aspect_playtime_medians, bin_of, count_aspects, median_minutes,
                                    pick_strengths_cautions, playtime_bins, sentiment_of)
from backend.pipeline.reference_update import evaluate
from backend.services.review_selection import has_label, most_helpful

STORE_KEYS = ("name_ko", "name_en", "image_url", "genres", "play_modes", "price",
              "korean_supported", "gamepad_support", "requirements")
SENTIMENT_TO_LABEL = {"positive": "긍정", "neutral": "보통", "negative": "부정", "info": "기타"}


def to_kst(unix_seconds: int | None) -> str | None:
    if unix_seconds is None:
        return None
    return datetime.fromtimestamp(unix_seconds, KST).isoformat()


# ---------- 검증 ----------

def validate(ai_game: dict, stats_rows: list[dict], situation_rows: list[dict]) -> None:
    """AI 데이터가 명세와 맞는지. 틀리면 ValueError."""
    app_id = ai_game["appid"]
    errors = []
    for name, rows in (("reviews_stats", stats_rows), ("reviews_situations", situation_rows)):
        other_app = {r["appid"] for r in rows} - {app_id}
        if other_app:
            errors.append(f"{name}에 다른 게임 리뷰가 있음: {sorted(other_app)}")
        ids = [r["recommendationid"] for r in rows]
        if len(ids) != len(set(ids)):
            errors.append(f"{name}에 중복 recommendationid가 있음")

    if ai_game["stats_sample"]["count"] != len(stats_rows):
        errors.append(f"stats_sample.count {ai_game['stats_sample']['count']} != 리뷰 {len(stats_rows)}건")

    summaries = ai_game["aspect_summaries"]
    if [s["code"] for s in summaries] != list(ASPECTS):
        errors.append("aspect_summaries가 15개 코드표 순서가 아님")
    else:
        for s, c in zip(summaries, count_aspects(stats_rows)):
            mine = (c["evaluated_count"], c["positive_count"], c["neutral_count"], c["negative_count"], c["info_count"])
            theirs = (s["n"], s["counts"]["positive"], s["counts"]["neutral"], s["counts"]["negative"], s["counts"]["info"])
            if mine != theirs:
                errors.append(f"{s['code']} 건수가 다름: 직접 센 값 {mine}, AI {theirs}")

    for situation in SITUATIONS:
        missing = {"count", "years_used", "short"} - set(ai_game["situations"].get(situation, {}))
        if missing:
            errors.append(f"situations.{situation}에 {sorted(missing)} 없음")
            continue
        n = sum(situation in r["situations"] for r in situation_rows)
        if n != ai_game["situations"][situation]["count"]:
            errors.append(f"situations.{situation}.count {ai_game['situations'][situation]['count']} != 리뷰 {n}건")
        if n > SITUATION_MAX_REVIEWS:
            errors.append(f"{situation} 묶음이 {SITUATION_MAX_REVIEWS}건 초과")

    if errors:
        raise ValueError(f"{app_id}: " + "; ".join(errors))


# ---------- 응답 만들기 ----------

def _evidence(row: dict, aspect: dict) -> list[dict]:
    return locate_all(row["review"], aspect["evidence"])


def representative_review(rows: list[dict], aspect_id: str, sentiment: str) -> dict | None:
    """장점·주의의 대표 리뷰: 그 속성에 그 감성 라벨이 붙은 리뷰 중 선정 규칙(review_selection)으로 1건."""
    label = SENTIMENT_TO_LABEL[sentiment]
    r = most_helpful(rows, has_label(aspect_id, label))
    if r is None:
        return None
    a = next(a for a in r["aspects"] if a["code"] == aspect_id and a["label"] == label)
    return {"review_id": r["recommendationid"], "text": r["review"], "evidence": _evidence(r, a),
            "playtime_at_review_minutes": r["author_playtime_at_review"], "helpful_votes": r["votes_up"]}


def build_reviews(rows: list[dict], bins: list[dict]) -> list[dict]:
    """/reviews 검색 대상 항목 전체 (리뷰 1개 × 속성 라벨 1개). info 항목도 넣는다. 필터·정렬은 services/reviews.py."""
    items = []
    for r in rows:
        for a in aspect_labels(r):
            items.append({
                "review_id": r["recommendationid"],
                "aspect_id": a["code"],
                "sentiment": sentiment_of(a["label"]),
                "bin_id": bin_of(r["author_playtime_at_review"], bins),
                "text": r["review"],
                "evidence": _evidence(r, a),
                "playtime_at_review_minutes": r["author_playtime_at_review"],
                "created_at": to_kst(r["timestamp_created"]),
                "helpful_votes": r["votes_up"],
                "steam_recommended": r["voted_up"],
            })
    return items


def build_analysis(rows: list[dict], bins: list[dict], summaries: dict[str, dict]) -> dict:
    rows_by_bin: dict[str, list[dict]] = {b["bin_id"]: [] for b in bins}
    for r in rows:
        bin_id = bin_of(r["author_playtime_at_review"], bins)
        if bin_id is not None:
            rows_by_bin[bin_id].append(r)
    medians = aspect_playtime_medians(rows)
    per_bin = {bin_id: count_aspects(bin_rows) for bin_id, bin_rows in rows_by_bin.items()}

    aspects = []
    for i, overall in enumerate(count_aspects(rows)):
        aspect_id = overall.pop("aspect_id")
        bin_counts = []
        for bin_id, counts in per_bin.items():
            c = dict(counts[i])
            c.pop("aspect_id")
            bin_counts.append({"bin_id": bin_id, **c})
        s = summaries[aspect_id]
        # 요약: AI가 평가 3건 미만이라 sample_short로 표시한 속성만 null (그때 AI가 넣는 "평가가 거의 없어요" 문장은 쓰지 않는다)
        # 태그: 평가 10건 이상일 때만 (2026-12-13 결정, 비율과 같은 기준)
        summary = None if s["sample_short"] else s["summary"]
        aspects.append({
            "aspect_id": aspect_id,
            "playtime_median_minutes": medians[aspect_id],
            "overall": overall,
            "bins": bin_counts,
            "summary": summary,
            "tags": s["tags"] if summary is not None and overall["evaluated_count"] >= MIN_COUNT_FOR_TAGS else None,
        })
    return {
        "review_count": len(rows),
        "playtime_median_minutes": median_minutes([r["author_playtime_at_review"] for r in rows]),
        "bins": [{**b, "review_count": len(rows_by_bin[b["bin_id"]])} for b in bins],
        "aspects": aspects,
    }


def build_strengths_cautions(rows: list[dict], summaries: dict[str, dict]) -> tuple[list[dict], list[dict]]:
    strengths_src, cautions_src = pick_strengths_cautions(count_aspects(rows), len(rows))
    medians = aspect_playtime_medians(rows)  # /analysis와 같은 함수 → 두 API의 값이 항상 같다

    def item(a: dict, count_key: str, sentiment: str) -> dict:
        s = summaries[a["aspect_id"]]
        summary = None if s["sample_short"] else s["summary"]
        if summary is None:
            raise ValueError(f"{a['aspect_id']}: 평가 {a['evaluated_count']}건인데 AI 요약이 없음")
        return {"aspect_id": a["aspect_id"], count_key: a[count_key], "evaluated_count": a["evaluated_count"],
                "playtime_median_minutes": medians[a["aspect_id"]], "summary": summary,
                "representative_review": representative_review(rows, a["aspect_id"], sentiment)}

    return ([item(a, "positive_count", "positive") for a in strengths_src],
            [item(a, "negative_count", "negative") for a in cautions_src])


def _situation_group(situation_id: str, rows: list[dict], situations_of, *, years_used: int, is_short: bool,
                     threshold_minutes: int | None = None) -> dict:
    """묶음 하나. rows는 그 묶음 리뷰, situations_of(r)는 리뷰가 속한 묶음 목록."""
    rows = sorted(rows, key=lambda r: (r["timestamp_created"], int(r["recommendationid"])), reverse=True)  # 최신순
    evaluated = {code: 0 for code in ASPECTS}
    for r in rows:
        for code in {a["code"] for a in aspect_labels(r) if sentiment_of(a["label"]) != "info"}:
            evaluated[code] += 1
    top = sorted((code for code in ASPECTS if evaluated[code] > 0),
                 key=lambda code: (-evaluated[code], list(ASPECTS).index(code)))[:3]
    return {
        "situation_id": situation_id,
        "review_count": len(rows),
        "years_used": years_used,
        "is_short": is_short,
        "threshold_minutes": threshold_minutes,
        "top_aspects": [{"aspect_id": code, "review_count": evaluated[code]} for code in top],
        "reviews": [{
            "review_id": r["recommendationid"],
            "text": r["review"],
            "steam_recommended": r["voted_up"],
            "playtime_at_review_minutes": r["author_playtime_at_review"],
            "created_at": to_kst(r["timestamp_created"]),
            "helpful_votes": r["votes_up"],
            "refunded": r["refunded"],
            "situations": situations_of(r),
            "aspects": [{"aspect_id": a["code"], "sentiment": sentiment_of(a["label"]), "evidence": _evidence(r, a)}
                        for a in aspect_labels(r)],
        } for r in rows],
    }


def build_situations(situation_rows: list[dict], meta: dict, stats_rows: list[dict], reference: dict,
                     stats_years_used: int) -> list[dict]:
    """상황별 리뷰 묶음. 세 묶음은 AI가 고른 reviews_situations.json 그대로(정렬·집계만 한다).
    네 번째 after_update는 통계 표본에서 기준 업데이트 이후 리뷰를 최신순으로 최대 30건 (보여 줄 때만)."""
    groups = [
        _situation_group(
            situation, [r for r in situation_rows if situation in r["situations"]],
            lambda r: [s for s in SITUATIONS if s in r["situations"]],
            years_used=meta[situation]["years_used"], is_short=meta[situation]["short"],
            threshold_minutes=meta[situation].get("threshold_minutes") if situation == "top_playtime" else None)
        for situation in SITUATIONS
    ]
    if reference["display"]:
        after = [r for r in stats_rows if r["timestamp_created"] >= reference["date"]]
        after = sorted(after, key=lambda r: (r["timestamp_created"], int(r["recommendationid"])), reverse=True)
        after = after[:SITUATION_MAX_REVIEWS]
        groups.append(_situation_group(AFTER_UPDATE, after, lambda r: [AFTER_UPDATE],
                                       years_used=stats_years_used, is_short=len(after) < SITUATION_MAX_REVIEWS))
    return groups


def steam_score(ai_score: dict) -> dict:
    return {
        key: {"positive_count": v["positive"], "negative_count": v["negative"], "total_count": v["total"], "label": v["desc"]}
        for key, v in ai_score.items()
    }


def build_game(ai_game: dict, stats_rows: list[dict], situation_rows: list[dict], store: dict,
               update: dict | None, published_at: str) -> dict:
    """ready 게임 한 개의 응답 파일 전부. {"game", "analysis", "reviews", "situations", "aspect_counts"}"""
    validate(ai_game, stats_rows, situation_rows)
    app_id = ai_game["appid"]
    summaries = {s["code"]: s for s in ai_game["aspect_summaries"]}
    bins = playtime_bins(stats_rows)
    strengths, cautions = build_strengths_cautions(stats_rows, summaries)
    sample = ai_game["stats_sample"]
    reference = evaluate(update, [r["timestamp_created"] for r in stats_rows])
    header = {"app_id": app_id, "analysis_status": "ready", "last_published_at": published_at}

    game = {
        **header,
        **{key: store[key] for key in STORE_KEYS},
        "headline": ai_game["headline"],
        "description": ai_game["description"],
        "stats_sample": {
            "review_count": len(stats_rows),
            "population_count": sample["population_count"],
            "years_used": sample["years_used"],
            "oldest_review_at": to_kst(sample["period_from"]),
            "newest_review_at": to_kst(sample["period_to"]),
            "collected_at": to_kst(ai_game["collected_at"]),
        },
        "reference_update": {**reference, "date": to_kst(reference["date"])},
        "steam_score": steam_score(ai_game["steam_score"]),
        "strengths": strengths,
        "cautions": cautions,
    }
    return {
        "game": game,
        "analysis": {**header, **build_analysis(stats_rows, bins, summaries)},
        "reviews": build_reviews(stats_rows, bins),
        "situations": {**header, "groups": build_situations(
            situation_rows, ai_game["situations"], stats_rows, reference, sample["years_used"])},
        # 추천 계산 재료: 속성 15개 전체 집계 (info 제외)
        "aspect_counts": [{k: v for k, v in c.items() if k != "info_count"} for c in count_aspects(stats_rows)],
    }


def build_not_ready(app_id: int, status: str, store: dict, published_at: str | None, game_extra: dict) -> dict:
    """overall_only / not_analyzed 게임. game_extra = 분석 필드 (not_analyzed면 모두 None)."""
    header = {"app_id": app_id, "analysis_status": status, "last_published_at": published_at}
    return {
        "game": {**header, **{key: store[key] for key in STORE_KEYS}, **game_extra},
        "analysis": {**header, "review_count": None, "playtime_median_minutes": None, "bins": None, "aspects": None},
        "reviews": [],
        "situations": {**header, "groups": None},
    }
