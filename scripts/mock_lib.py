"""mock 생성 스크립트들이 같이 쓰는 함수 (v0.3).

v0.3 mock은 "AI가 보낼 세 파일과 같은 모양의 데이터"를 먼저 만들고, 실데이터와 같은 변환 코드
(backend/pipeline/publish.py)로 응답 파일을 만든다. 여기에는 그 "AI 모양 데이터"를 만드는 부분만 있다.

- 리뷰: 더미 실데이터(reference_v08, 888건) 또는 synthetic_games.py의 가짜 리뷰
- 상황별 리뷰: 실제 AI는 한국어 리뷰 전체에서 뽑지만, mock은 표본 리뷰 안에서 같은 기준으로 뽑는다
- 속성 요약·해시태그: AI(LLM)가 만들 문장의 자리를 채우는 예시 문장. 실제 AI처럼 평가 3건 미만이면
  sample_short로 표시하고 "평가가 거의 없어요" 문장을 넣는다 (2026-12-13 실데이터 기준)
"""

import json
import math
import random
import statistics
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO))

from backend.constants import ASPECTS, SITUATION_MAX_REVIEWS, SITUATIONS  # noqa: E402
from backend.pipeline.stats import count_aspects  # noqa: E402

BACKEND = REPO / "backend"
DATA_FILE = BACKEND / "data" / "reviews_labeled.json"
EVENTS_DIR = BACKEND / "catalog" / "steam_events"
MOCKS_GAMES = BACKEND / "mocks" / "games"
YEAR_SECONDS = 365 * 24 * 3600


def game_ids() -> list[int]:
    """mocks/games/ 아래 game.json이 있는 게임 전부."""
    return sorted(int(p.parent.name) for p in MOCKS_GAMES.glob("*/game.json"))


def load_game_mock(app_id: int) -> dict:
    return json.loads((MOCKS_GAMES / str(app_id) / "game.json").read_text(encoding="utf-8"))


def write_mock(app_id: int, filename: str, data) -> Path:
    path = MOCKS_GAMES / str(app_id) / filename
    path.parent.mkdir(parents=True, exist_ok=True)  # 새 게임이면 폴더부터 만든다
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return path


def load_dummy_rows(app_id: int) -> list[dict]:
    """더미 실데이터(v0.8)의 한 게임 리뷰. v0.9.7에 없는 other 라벨은 지워서 AI 실데이터 모양으로 맞춘다."""
    rows = json.loads(DATA_FILE.read_text(encoding="utf-8"))
    out = []
    for r in rows:
        if r["appid"] == app_id:
            out.append({**r, "aspects": [a for a in r["aspects"] if a["code"] in ASPECTS]})
    return out


def load_events(app_id: int) -> list[dict]:
    """scripts/fetch_steam_events.py가 저장한 Steam 공지 목록."""
    return json.loads((EVENTS_DIR / f"{app_id}.json").read_text(encoding="utf-8"))


# ---------- 상황별 리뷰 (AI 명세 3-2를 표본 안에서 흉내) ----------

def pick_by_year(pool: list[dict], collected_at: int, rng: random.Random) -> tuple[list[dict], int]:
    """AI 명세 6장의 뽑기 규칙: 최근 1년에서 무작위 30건. 모자라면 최근 1년은 전부 쓰고, 그 전 1년에서
    모자란 만큼만 무작위로 채운다. 2년, 3년… 끝까지 넓힌다. (뽑은 리뷰, 쓴 햇수)"""
    chosen: list[dict] = []
    years = 0
    oldest = min((r["timestamp_created"] for r in pool), default=collected_at)
    while len(chosen) < SITUATION_MAX_REVIEWS and collected_at - years * YEAR_SECONDS > oldest:
        hi, lo = collected_at - years * YEAR_SECONDS, collected_at - (years + 1) * YEAR_SECONDS
        years += 1
        year_pool = [r for r in pool if lo < r["timestamp_created"] <= hi]
        need = SITUATION_MAX_REVIEWS - len(chosen)
        chosen += rng.sample(year_pool, need) if len(year_pool) > need else year_pool
    return chosen, max(years, 1)


def derive_situations(rows: list[dict], seed: int, collected_at: int) -> tuple[list[dict], dict]:
    """(reviews_situations 레코드, games.json의 situations 메타).

    - beginner: 작성 당시 플레이타임 120분 미만
    - top_playtime: 작성 당시 플레이타임 상위 1% (기준 = 99번째 백분위수, 분 단위 반올림)
    - refunded: refunded == true
    묶음마다 최대 30건을 pick_by_year로 고른다. 한 리뷰가 여러 묶음에 뽑히면 situations에 모두 적는다.
    """
    rng = random.Random(seed)
    pts = sorted(r["author_playtime_at_review"] for r in rows if r["author_playtime_at_review"] is not None)
    threshold = math.floor(statistics.quantiles(pts, n=100, method="inclusive")[98] + 0.5)
    pools = {
        "beginner": [r for r in rows if r["author_playtime_at_review"] is not None and r["author_playtime_at_review"] < 120],
        "top_playtime": [r for r in rows if r["author_playtime_at_review"] is not None and r["author_playtime_at_review"] >= threshold],
        "refunded": [r for r in rows if r["refunded"]],
    }
    picked: dict[str, list[str]] = {}
    meta = {}
    for situation in SITUATIONS:
        chosen, years_used = pick_by_year(pools[situation], collected_at, rng)
        for r in chosen:
            picked.setdefault(r["recommendationid"], []).append(situation)
        meta[situation] = {"count": len(chosen), "years_used": years_used,
                           "short": len(chosen) < SITUATION_MAX_REVIEWS}
    meta["top_playtime"]["threshold_minutes"] = threshold
    records = [{**r, "situations": picked[r["recommendationid"]]} for r in rows if r["recommendationid"] in picked]
    return records, meta


# ---------- 속성 요약·해시태그 (AI가 LLM으로 만들 자리를 채우는 예시) ----------

# 속성마다 (긍정 쪽, 부정 쪽) 예시 해시태그
TAGS = {
    "control_combat": (["#타격감", "#손맛"], ["#회피판정", "#조작불편"]),
    "rules": (["#빌드연구", "#전략성"], ["#단순한시스템"]),
    "difficulty": (["#도전욕구", "#적당한난이도"], ["#불친절한난이도", "#초반벽"]),
    "balance": (["#무기밸런스"], ["#사기무기", "#확률"]),
    "content": (["#할거리많음", "#사이드퀘스트"], ["#콘텐츠부족", "#반복"]),
    "progression": (["#성장하는맛"], ["#노가다", "#늘어지는중반"]),
    "world": (["#탐험", "#살아있는월드"], ["#빈맵", "#길찾기"]),
    "story": (["#몰입감", "#매력적인캐릭터"], ["#뻔한전개", "#개연성"]),
    "art": (["#그래픽", "#아트스타일"], ["#낡은그래픽"]),
    "sound": (["#배경음악", "#성우연기"], ["#단조로운음악"]),
    "tech": (["#최적화"], ["#프레임드랍", "#튕김"]),
    "ui": (["#깔끔한UI", "#친절한튜토리얼"], ["#불편한메뉴", "#안내부족"]),
    "multiplayer": (["#친구랑", "#빠른매칭"], ["#매칭대기", "#유저분위기"]),
    "ops": (["#꾸준한업데이트", "#소통"], ["#핵방치", "#느린대응"]),
    "price": (["#가성비"], ["#비싼가격", "#할인추천"]),
}
MIN_EVIDENCE_FOR_TAGS = 3  # 한쪽 근거가 3문장 미만이면 그쪽 태그는 [] (AI 명세 4장)
AI_MIN_MENTIONS_FOR_SUMMARY = 3  # AI가 요약을 만드는 최소 평가 건수 (실데이터 stats_sample.min_mentions_for_summary, 2026-12-13)


def default_summary(code: str, c: dict) -> str:
    name = ASPECTS[code]["name"]
    if c["positive_count"] > c["negative_count"]:
        return f"{name}에 대한 호평이 많고, 아쉽다는 의견은 상대적으로 적어요."
    if c["negative_count"] > c["positive_count"]:
        return f"{name}에 대해 아쉽다는 의견이 호평보다 많아요."
    return f"{name}에 대한 평가가 엇갈려요."


def aspect_summaries(rows: list[dict], custom: dict[str, str], prefix: str = "") -> list[dict]:
    """games.json의 aspect_summaries. 건수는 rows에서 직접 센다 (AI도 같은 값을 보내야 한다)."""
    out = []
    for c in count_aspects(rows):
        code = c["aspect_id"]
        short = c["evaluated_count"] < AI_MIN_MENTIONS_FOR_SUMMARY
        pos_tags, neg_tags = TAGS[code]
        name = ASPECTS[code]["name"]
        out.append({
            "code": code,
            "name": name,
            # 실제 AI는 short일 때도 summary에 안내 문장을 넣는다 (백엔드는 이 문장을 쓰지 않고 null로 준다)
            "summary": (f"리뷰에서 {name}에 대한 평가가 거의 없어요." if short
                        else prefix + custom.get(code, default_summary(code, c))),
            "tags": None if short else {
                "positive": pos_tags if c["positive_count"] >= MIN_EVIDENCE_FOR_TAGS else [],
                "negative": neg_tags if c["negative_count"] >= MIN_EVIDENCE_FOR_TAGS else [],
            },
            "n": c["evaluated_count"],
            "counts": {"positive": c["positive_count"], "neutral": c["neutral_count"],
                       "negative": c["negative_count"], "info": c["info_count"]},
            "sample_short": short,
        })
    return out


def make_ai_game(app_id: int, rows: list[dict], situation_meta: dict, *, headline: str, description: str,
                 collected_at: int, steam_score: dict, population_count: int, summaries: dict[str, str],
                 summary_prefix: str = "") -> dict:
    """games.json 객체 하나 (AI 명세 4장 모양)."""
    period_from = min(r["timestamp_created"] for r in rows)
    return {
        "appid": app_id,
        "headline": headline,
        "description": description,
        "collected_at": collected_at,
        "steam_score": steam_score,
        "aspect_summaries": aspect_summaries(rows, summaries, summary_prefix),
        "stats_sample": {
            "count": len(rows),
            "period_from": period_from,
            "period_to": max(r["timestamp_created"] for r in rows),
            "years_used": max(1, math.ceil((collected_at - period_from) / YEAR_SECONDS)),
            "population_count": population_count,
            "min_mentions_for_summary": AI_MIN_MENTIONS_FOR_SUMMARY,
        },
        "situations": situation_meta,
    }
