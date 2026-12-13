"""v0.3 mock 전부 만들기. 실행: python scripts/make_mocks.py

흐름 (실데이터 반영과 같은 순서)
1. 게임마다 AI가 보내는 세 파일을 준비한다
   - 1627720, 1091500, 730: AI가 보낸 실데이터 파일 그대로 (backend/data/{게임 폴더}, AI_GAMES)
   - 578080: 더미 실데이터(reference_v08)로 같은 모양을 만든다 (mock_lib) / 9999003~5: synthetic_games.py의 가짜 리뷰
2. 기준 업데이트: Steam 공지 스냅샷(backend/data/steam_events)에서 가장 최근 '주요 업데이트'를 고른다 (가짜 게임은 가짜 공지)
3. backend/pipeline/publish.py로 응답 파일을 만든다: game, analysis, reviews, situations
4. 추천 후보(recommendations.json), 관리자 mock(make_mock_admin.py)

사람이 쓰는 것은 게임 기본 정보(상점 정보 자리), 게임 소개, 일부 속성 요약 문구뿐이다.
장점·주의, 대표 리뷰, 구간, 건수는 모두 규칙으로 정한다.
"""

import json
import runpy
from datetime import datetime

from mock_lib import (MOCKS_GAMES, derive_situations, load_dummy_rows, load_events, make_ai_game,  # 경로 설정이 먼저
                      write_mock)

import synthetic_games  # noqa: E402
from backend.constants import ASPECTS, KST  # noqa: E402
from backend.pipeline.evidence import locate  # noqa: E402
from backend.pipeline.publish import build_game, build_not_ready, steam_score  # noqa: E402
from backend.pipeline.reference_update import pick_major_update  # noqa: E402
from backend.pipeline.stats import bin_of, playtime_bins  # noqa: E402


def ts(text: str) -> int:
    return int(datetime.fromisoformat(text).timestamp())


def score(ko: tuple[int, int, str], all_: tuple[int, int, str]) -> dict:
    """AI 형식의 steam_score. (추천, 비추천, Steam 평가 문구)"""
    return {key: {"positive": p, "negative": n, "total": p + n, "desc": desc}
            for key, (p, n, desc) in (("korean", ko), ("all", all_))}


# ---------- 실제 게임 (리뷰 = 더미 실데이터) ----------

REAL_GAMES = {
    578080: {
        "store": {
            "name_ko": "배틀그라운드", "name_en": "PUBG: BATTLEGROUNDS",
            "image_url": "https://cdn.cloudflare.steamstatic.com/steam/apps/578080/header.jpg",
            "genres": ["액션", "어드벤처", "대규모 멀티플레이어"], "play_modes": ["온라인 멀티"],
            "price": {"is_free": True, "amount": 0, "currency": "KRW"},
            "korean_supported": True, "gamepad_support": False,
            "requirements": {
                "minimum": "Windows 10 64비트 / Intel Core i5-4430 / 8GB RAM / GTX 960 2GB",
                "recommended": "Windows 10 64비트 / Intel Core i5-6600K / 16GB RAM / GTX 1060 3GB",
            },
        },
        "headline": "최대 100명이 한 섬에 떨어져 마지막 생존자를 가리는 배틀로얄 슈팅 게임",
        "description": "낙하산으로 섬에 내려 무기와 장비를 모으고, 점점 좁아지는 안전 구역 안에서 다른 플레이어와 싸우며 끝까지 살아남는 게임이에요. 혼자 또는 친구들과 팀을 이뤄 플레이할 수 있어요.",
        "collected_at": ts("2026-12-04T17:45:00+09:00"),
        "published_at": "2026-12-04T18:15:00+09:00",
        # 예시 값 (실제 값은 AI가 보낸다)
        "steam_score": score((61230, 48410, "Mixed"), (1452300, 1021800, "Mixed")),
        "summaries": {
            "ops": "핵 대응과 계정 정지 문의 처리에 대한 불만이 많아요.",
            "tech": "튕김, 접속 오류, 안티치트 문제를 겪었다는 리뷰가 많아요.",
            "multiplayer": "핵 사용자와 팀원 매너 문제로 게임 환경이 나빠졌다는 의견이 많아요.",
            "difficulty": "처음엔 어렵지만 익숙해지면 할 만하다는 의견이 있어요.",
            "price": "무료 전환 뒤 유료 상품 가격이 비싸다는 의견이 있어요.",
        },
    },
}

# ---------- AI 실데이터 게임 (AI 담당자가 보낸 세 파일 그대로, 2026-12-13 첫 전달) ----------
# backend/data/{folder}/ 의 games.json, reviews_stats.json, reviews_situations.json을 읽는다 (git에 안 올라감).
# 상점 정보는 Steam 상점(appdetails, 한국 기준)에서 2026-12-13에 확인해 손으로 옮겼다. 정식 수집은 실데이터 모드에서.

AI_DATA_DIR = MOCKS_GAMES.parents[1] / "data"

AI_GAMES = {
    1627720: {
        "folder": "p의 거짓",
        "store": {
            "name_ko": "P의 거짓", "name_en": "Lies of P",
            "image_url": "https://cdn.cloudflare.steamstatic.com/steam/apps/1627720/header.jpg",
            "genres": ["액션", "어드벤처", "RPG"], "play_modes": ["싱글플레이"],
            "price": {"is_free": False, "amount": 64800, "currency": "KRW"},
            "korean_supported": True, "gamepad_support": True,
            "requirements": {
                "minimum": "Windows 10 64비트 / AMD Ryzen 3 1200, Intel Core i3-6300 / 8GB RAM / RX 560 4GB, GTX 960 4GB",
                "recommended": "Windows 10 64비트 / AMD Ryzen 3 1200, Intel Core i3-6300 / 16GB RAM / RX 6500 XT 4GB, GTX 1660 6GB",
            },
        },
        "published_at": "2026-12-13T11:00:00+09:00",
    },
    1091500: {
        "folder": "사이버펑크2077",
        "store": {
            "name_ko": "사이버펑크 2077", "name_en": "Cyberpunk 2077",
            "image_url": "https://cdn.cloudflare.steamstatic.com/steam/apps/1091500/header.jpg",
            "genres": ["RPG"], "play_modes": ["싱글플레이"],
            "price": {"is_free": False, "amount": 66000, "currency": "KRW"},
            "korean_supported": True, "gamepad_support": True,
            "requirements": {
                "minimum": "Windows 10 64비트 / Core i7-6700, Ryzen 5 1600 / 12GB RAM / GTX 1060 6GB, RX 580 8GB / SSD 70GB",
                "recommended": "Windows 10 64비트 / Core i7-12700, Ryzen 7 7800X3D / 16GB RAM / RTX 2060 SUPER, RX 5700 XT / SSD 70GB",
            },
        },
        "published_at": "2026-12-13T11:00:00+09:00",
    },
    730: {
        "folder": "카운터 스트라이크2",
        "store": {
            "name_ko": "카운터 스트라이크 2", "name_en": "Counter-Strike 2",
            "image_url": "https://cdn.cloudflare.steamstatic.com/steam/apps/730/header.jpg",
            "genres": ["액션", "무료 플레이"], "play_modes": ["온라인 멀티"],
            "price": {"is_free": True, "amount": 0, "currency": "KRW"},
            "korean_supported": True, "gamepad_support": False,
            "requirements": {
                "minimum": "Windows 10 / Intel Core i5 750 이상 (4코어) / 8GB RAM / VRAM 1GB 이상, DirectX 11 / 85GB",
                "recommended": None,
            },
        },
        "published_at": "2026-12-13T11:00:00+09:00",
    },
}


def load_ai_files(folder: str) -> tuple[dict, list[dict], list[dict]]:
    """AI가 보낸 한 게임분: (games.json의 객체, reviews_stats, reviews_situations)."""
    base = AI_DATA_DIR / folder

    def read(name: str):
        return json.loads((base / name).read_text(encoding="utf-8"))

    return read("games.json")[0], read("reviews_stats.json"), read("reviews_situations.json")

# ---------- 화면 확인용 가짜 게임 (리뷰 = synthetic_games.py) ----------

TEST_BASIC = {
    "image_url": "https://placehold.co/460x215?text=TEST",
    "korean_supported": True,
    "requirements": {"minimum": "테스트용 최소 사양", "recommended": "테스트용 권장 사양"},
}

SYNTHETIC_GAMES = {
    9999003: {
        "store": {**TEST_BASIC, "name_ko": "[테스트] 패턴 확인용 액션 게임", "name_en": "[TEST] Pattern Action",
                  "genres": ["액션", "RPG"], "play_modes": ["싱글플레이"],
                  "price": {"is_free": False, "amount": 32000, "currency": "KRW"}, "gamepad_support": True},
        "headline": "[테스트] 무너진 성채를 탐험하며 강해지는 액션 RPG",
        "description": "[테스트] 화면 확인용 가상 게임이에요. 성채 곳곳을 탐험하고 장비를 모아 강력한 보스에 도전해요.",
        "published_at": "2026-12-06T12:00:00+09:00",
        "steam_score": score((820, 180, "Very Positive"), (9400, 2100, "Mostly Positive")),
    },
    9999004: {
        "store": {**TEST_BASIC, "name_ko": "[테스트] 협동 생존 게임", "name_en": "[TEST] Co-op Survival",
                  "genres": ["생존", "오픈 월드"], "play_modes": ["온라인 협동", "싱글플레이"],
                  "price": {"is_free": True, "amount": 0, "currency": "KRW"}, "gamepad_support": False},
        "headline": "[테스트] 친구들과 함께 거친 섬에서 살아남는 생존 게임",
        "description": "[테스트] 화면 확인용 가상 게임이에요. 자원을 모아 기지를 짓고, 밤마다 몰려오는 위협을 함께 막아 내요.",
        "published_at": "2026-12-06T12:30:00+09:00",
        "steam_score": score((1310, 1190, "Mixed"), (25000, 21000, "Mixed")),
    },
    9999005: {
        "store": {**TEST_BASIC, "name_ko": "[테스트] 스토리 어드벤처 게임", "name_en": "[TEST] Story Adventure",
                  "genres": ["어드벤처", "인디"], "play_modes": ["싱글플레이"],
                  "price": {"is_free": False, "amount": 18500, "currency": "KRW"}, "gamepad_support": True},
        "headline": "[테스트] 사라진 동생을 찾아 떠나는 짧고 진한 여행",
        "description": "[테스트] 화면 확인용 가상 게임이에요. 손으로 그린 듯한 마을을 여행하며 사람들의 사연을 듣고 단서를 모아요.",
        "published_at": "2026-12-06T13:00:00+09:00",
        "steam_score": score((2400, 60, "Overwhelmingly Positive"), (41000, 900, "Overwhelmingly Positive")),
    },
}

# ---------- 상태 확인용 가짜 게임 (명세 1-7) ----------

STATUS_BASIC = {
    "image_url": "https://placehold.co/460x215?text=TEST",
    "genres": ["테스트"], "play_modes": ["싱글플레이"],
    "price": {"is_free": False, "amount": 10000, "currency": "KRW"},
    "korean_supported": True, "gamepad_support": False,
    "requirements": {"minimum": "테스트용 최소 사양", "recommended": None},
}


def fake_review(review_id: str, text: str, phrase: str) -> dict:
    return {"review_id": review_id, "text": text, "evidence": [locate(text, phrase)],
            "playtime_at_review_minutes": 600, "helpful_votes": 3}


OVERALL_ONLY = {
    "app_id": 9999001, "status": "overall_only", "published_at": "2026-12-05T09:00:00+09:00",
    "store": {**STATUS_BASIC, "name_ko": "[테스트] 전체 집계만 있는 게임", "name_en": "[TEST] Overall Only"},
    "extra": {
        "headline": "[테스트] 상세 분석 전, 전체 집계만 있는 상태",
        "description": "analysis_status = overall_only 화면 확인용 가짜 게임이에요. 장점·주의는 있지만 분석·상황별 리뷰·리뷰 목록은 비어 있어요.",
        "stats_sample": {"review_count": 120, "population_count": 120, "years_used": 1,
                         "oldest_review_at": "2026-01-10T12:00:00+09:00", "newest_review_at": "2026-12-01T20:00:00+09:00",
                         "collected_at": "2026-12-05T08:40:00+09:00"},
        "reference_update": None,
        "steam_score": steam_score(score((300, 120, "Mostly Positive"), (5200, 1900, "Mostly Positive"))),
        "strengths": [{
            "aspect_id": "art", "positive_count": 40, "evaluated_count": 50, "playtime_median_minutes": 900,
            "summary": "[테스트] 그래픽 평가가 좋아요.",
            "representative_review": fake_review("9999001001", "[테스트 리뷰] 그래픽이 예뻐요.", "그래픽이 예뻐요"),
        }],
        "cautions": [{
            "aspect_id": "tech", "negative_count": 30, "evaluated_count": 45, "playtime_median_minutes": 1500,
            "summary": "[테스트] 최적화 불만이 있어요.",
            "representative_review": fake_review("9999001002", "[테스트 리뷰] 프레임이 자주 떨어져요.", "프레임이 자주 떨어져요"),
        }],
    },
    # 추천 후보용 게임 전체 집계: (긍정, 보통, 부정). 장점(art)·주의(tech) 건수와 맞춘다. 나머지는 0건
    "counts": {"art": (40, 5, 5), "sound": (6, 1, 1), "tech": (10, 5, 30), "price": (2, 1, 3)},
}

NOT_ANALYZED = {
    "app_id": 9999002, "status": "not_analyzed", "published_at": None,
    "store": {**STATUS_BASIC, "name_ko": "[테스트] 아직 분석하지 않은 게임", "name_en": "[TEST] Not Analyzed"},
    "extra": {key: None for key in ("headline", "description", "stats_sample", "reference_update",
                                    "steam_score", "strengths", "cautions")},
}

RECOMMENDATION_KEYS = ("app_id", "analysis_status", "last_published_at", "name_ko", "name_en",
                       "image_url", "price", "genres", "play_modes")


def write_outputs(app_id: int, out: dict) -> None:
    for name in ("game", "analysis", "reviews", "situations"):
        write_mock(app_id, f"{name}.json", out[name])


def candidate(out: dict, aspect_counts: list[dict] | None) -> dict:
    return {**{key: out["game"][key] for key in RECOMMENDATION_KEYS}, "aspects": aspect_counts}


def summary_line(app_id: int, rows: list[dict], out: dict) -> None:
    g = out["game"]
    print(app_id, len(rows), "reviews",
          "bins", [(b["min_minutes"], b["max_minutes_exclusive"], b["review_count"]) for b in out["analysis"]["bins"]],
          "strengths", [s["aspect_id"] for s in g["strengths"]], "cautions", [c["aspect_id"] for c in g["cautions"]],
          "reference", g["reference_update"]["display"], g["reference_update"]["hidden_reason"],
          "situations", [(x["situation_id"], x["review_count"]) for x in out["situations"]["groups"]])


def main() -> None:
    candidates = []

    for app_id, info in AI_GAMES.items():
        ai_game, rows, situation_rows = load_ai_files(info["folder"])
        assert ai_game["appid"] == app_id, f"{info['folder']}: appid {ai_game['appid']} != {app_id}"
        update = pick_major_update(load_events(app_id), cutoff=ai_game["collected_at"])
        out = build_game(ai_game, rows, situation_rows, info["store"], update, info["published_at"])
        write_outputs(app_id, out)
        candidates.append(candidate(out, out["aspect_counts"]))
        summary_line(app_id, rows, out)

    for app_id, info in {**REAL_GAMES, **SYNTHETIC_GAMES}.items():
        synthetic = app_id in SYNTHETIC_GAMES
        rows = synthetic_games.rows(app_id) if synthetic else load_dummy_rows(app_id)
        collected_at = synthetic_games.COLLECTED_AT if synthetic else info["collected_at"]
        events = synthetic_games.EVENTS[app_id] if synthetic else load_events(app_id)
        situation_rows, situation_meta = derive_situations(rows, seed=app_id, collected_at=collected_at)
        ai_game = make_ai_game(
            app_id, rows, situation_meta, headline=info["headline"], description=info["description"],
            collected_at=collected_at, steam_score=info["steam_score"], population_count=len(rows),
            summaries=info.get("summaries", {}), summary_prefix="[테스트] " if synthetic else "",
        )
        update = pick_major_update(events, cutoff=collected_at)
        out = build_game(ai_game, rows, situation_rows, info["store"], update, info["published_at"])

        if synthetic:  # 생성 범위대로 구간이 나뉘는지 확인
            bins = playtime_bins(rows)
            expected = synthetic_games.expected_bins(app_id)
            wrong = [r["recommendationid"] for r in rows
                     if bin_of(r["author_playtime_at_review"], bins) != expected[r["recommendationid"]]]
            assert not wrong, f"{app_id}: 의도와 다른 구간에 들어간 리뷰 {len(wrong)}개. SEGMENTS를 조정할 것 {bins}"

        write_outputs(app_id, out)
        candidates.append(candidate(out, out["aspect_counts"]))
        summary_line(app_id, rows, out)

    for game in (OVERALL_ONLY, NOT_ANALYZED):
        out = build_not_ready(game["app_id"], game["status"], game["store"], game["published_at"], game["extra"])
        write_outputs(game["app_id"], out)
        counts = None
        if "counts" in game:
            counts = []
            for code in ASPECTS:
                p, n, q = game["counts"].get(code, (0, 0, 0))
                counts.append({"aspect_id": code, "positive_count": p, "neutral_count": n,
                               "negative_count": q, "evaluated_count": p + n + q})
        candidates.append(candidate(out, counts))
        print(game["app_id"], game["status"])

    candidates.sort(key=lambda c: c["app_id"])
    path = MOCKS_GAMES.parent / "recommendations.json"
    path.write_text(json.dumps(candidates, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("wrote", path.relative_to(path.parents[2]))

    runpy.run_path(str(MOCKS_GAMES.parents[2] / "scripts" / "make_mock_admin.py"), run_name="__main__")


if __name__ == "__main__":
    main()
