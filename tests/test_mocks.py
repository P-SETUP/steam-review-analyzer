"""mock JSON이 명세(schemas)와 맞는지, API가 명세대로 응답하는지 검사한다 (명세 v0.3).

실행: 저장소 최상위에서 `pytest`
"""

import json
import math
from datetime import datetime
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pydantic import TypeAdapter

from backend import repository
from backend.config import MOCKS_DIR
from backend.constants import ASPECTS, MIN_AFTER_UPDATE_COUNT, MIN_COUNT_FOR_TAGS
from backend.main import app
from backend.schemas.admin import GameUpdateRecord, UpdateRequest
from backend.schemas.game import GameAnalysis, GameDetail, GameSituations
from backend.schemas.recommendation import RecommendationCandidate
from backend.schemas.review import ReviewItem
from backend.services.review_selection import usable_reviews

client = TestClient(app)

# mock 파일 종류 → 검사할 모양. 새 API의 schema를 만들면 여기에 한 줄씩 추가한다.
# reviews.json은 응답 하나가 아니라 "검색 대상 항목 목록"이라 list[ReviewItem]
MOCK_SCHEMAS = {
    "games/*/game.json": GameDetail,
    "games/*/analysis.json": GameAnalysis,
    "games/*/situations.json": GameSituations,
    "games/*/reviews.json": list[ReviewItem],
    "recommendations.json": list[RecommendationCandidate],
    "admin/game-updates.json": list[GameUpdateRecord],
    "admin/update-requests.json": list[UpdateRequest],
}

# game.json과 상태를 맞춰야 하는 게임별 mock 파일. 새 API를 만들면 여기에 추가한다.
GAME_SUB_MOCKS = ["analysis.json", "situations.json"]

GAME_DIRS = sorted(p.parent for p in MOCKS_DIR.glob("games/*/game.json"))

REAL_GAMES = [578080, 1627720, 1091500, 730]  # AI 실데이터 (578080은 2026-12-14에 더미에서 실데이터로 바뀜)
SYNTHETIC_GAMES = [9999003, 9999004, 9999005]  # 화면 확인용 가짜 ready 게임 (scripts/synthetic_games.py)
READY_GAMES = REAL_GAMES + SYNTHETIC_GAMES
OVERALL_ONLY_GAME = 9999001  # 상태 테스트용 가짜 게임
NOT_ANALYZED_GAME = 9999002  # 상태 테스트용 가짜 게임
NOT_READY_GAMES = [OVERALL_ONLY_GAME, NOT_ANALYZED_GAME]
PATTERN_GAME = 9999003


def _mock_files() -> list:
    return [
        pytest.param(path, model, id=str(path.relative_to(MOCKS_DIR)))
        for pattern, model in MOCK_SCHEMAS.items()
        for path in sorted(MOCKS_DIR.glob(pattern))
    ]


def _load(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def _items(app_id: int) -> list[dict]:
    return _load(MOCKS_DIR / "games" / str(app_id) / "reviews.json")


def _game(app_id: int) -> dict:
    res = client.get(f"/api/games/{app_id}")
    assert res.status_code == 200
    return res.json()


def _analysis(app_id: int) -> dict:
    res = client.get(f"/api/games/{app_id}/analysis")
    assert res.status_code == 200
    return res.json()


def _reviews(app_id: int = 578080, **params) -> dict:
    res = client.get(f"/api/games/{app_id}/reviews", params=params)
    assert res.status_code == 200, res.text
    return res.json()


def _js_slice(text: str, start: int, end: int) -> str:
    return text.encode("utf-16-le")[start * 2:end * 2].decode("utf-16-le")


# ---------- mock 파일 검사 ----------

@pytest.mark.parametrize("path, model", _mock_files())
def test_mock_matches_schema(path: Path, model):
    """필드 이름, 타입, 허용 값(aspect_id, analysis_status 등)이 명세와 맞는지."""
    TypeAdapter(model).validate_python(_load(path))  # 모델이든 list[모델]이든 검사


@pytest.mark.parametrize("path", sorted(MOCKS_DIR.glob("games/*/game.json")), ids=lambda p: p.parent.name)
def test_game_mock_app_id_matches_folder(path: Path):
    """mocks/games/578080/game.json 안의 app_id가 578080인지 (복사하고 안 고친 실수 방지)."""
    assert _load(path)["app_id"] == int(path.parent.name)


@pytest.mark.parametrize("game_dir", GAME_DIRS, ids=lambda p: p.name)
@pytest.mark.parametrize("filename", GAME_SUB_MOCKS)
def test_sub_mock_consistent_with_game(game_dir: Path, filename: str):
    """같은 게임의 mock끼리 app_id, analysis_status, last_published_at이 같은지."""
    game, sub = _load(game_dir / "game.json"), _load(game_dir / filename)
    for key in ("app_id", "analysis_status", "last_published_at"):
        assert sub[key] == game[key], f"{filename}의 {key}가 game.json과 다름"


# ---------- 상태별 응답 (명세 1-7) ----------

@pytest.mark.parametrize("app_id", READY_GAMES + NOT_READY_GAMES)
def test_get_game_ok(app_id: int):
    assert _game(app_id)["app_id"] == app_id


def test_overall_only_game_has_full_detail():
    """overall_only여도 games는 전체 필드를 준다."""
    body = _game(OVERALL_ONLY_GAME)
    assert body["analysis_status"] == "overall_only"
    assert body["strengths"] and body["cautions"] and body["stats_sample"] and body["steam_score"]
    assert body["last_published_at"] is not None


def test_not_analyzed_game_has_basic_info_only():
    """not_analyzed면 기본 정보만, 분석 필드는 null."""
    body = _game(NOT_ANALYZED_GAME)
    assert body["analysis_status"] == "not_analyzed"
    assert body["name_ko"] and body["price"]
    for key in ("strengths", "cautions", "last_published_at", "headline", "description",
                "stats_sample", "reference_update", "steam_score"):
        assert body[key] is None, key


@pytest.mark.parametrize("app_id", NOT_READY_GAMES)
@pytest.mark.parametrize("path, null_fields", [
    ("analysis", ["review_count", "playtime_median_minutes", "bins", "aspects"]),
    ("situations", ["groups"]),
])
def test_not_ready_game_data_fields_are_null(app_id: int, path: str, null_fields: list[str]):
    """overall_only / not_analyzed면 데이터 필드는 []가 아니라 null."""
    res = client.get(f"/api/games/{app_id}/{path}")
    assert res.status_code == 200
    for key in null_fields:
        assert res.json()[key] is None, key


@pytest.mark.parametrize("app_id", NOT_READY_GAMES)
def test_not_ready_game_reviews_are_empty(app_id: int):
    body = _reviews(app_id, aspect_id="art")
    assert body["total"] == 0 and body["items"] == []
    assert body["counts"]["sentiment"] == {"positive": 0, "neutral": 0, "negative": 0, "info": 0}


@pytest.mark.parametrize("url", [
    "/api/games/12345",
    "/api/games/12345/analysis",
    "/api/games/12345/situations",
    "/api/games/12345/reviews?aspect_id=tech",
])
def test_not_found_uses_error_format(url: str):
    res = client.get(url)
    assert res.status_code == 404
    assert res.json() == {"error": {"code": "GAME_NOT_FOUND", "message": "게임을 찾을 수 없어요."}}


@pytest.mark.parametrize("url", ["/api/games/578080/beginner-guide", "/api/games/578080/complaints"])
def test_deleted_apis_are_gone(url: str):
    """v0.3: 입문 가이드·불만 TOP 5 API 삭제 확정."""
    assert client.get(url).status_code == 404


def test_get_game_non_number_is_422():
    assert client.get("/api/games/abc").status_code == 422


# ---------- games (명세 3-2) ----------

@pytest.mark.parametrize("app_id", READY_GAMES)
def test_stats_sample_matches_analysis(app_id: int):
    game, analysis = _game(app_id), _analysis(app_id)
    sample = game["stats_sample"]
    assert sample["review_count"] == analysis["review_count"]
    assert sample["oldest_review_at"] <= sample["newest_review_at"] <= sample["collected_at"]
    created = sorted(i["created_at"] for i in _items(app_id))
    assert datetime.fromisoformat(created[0]) >= datetime.fromisoformat(sample["oldest_review_at"])


@pytest.mark.parametrize("app_id", READY_GAMES + [OVERALL_ONLY_GAME])
def test_steam_score_totals(app_id: int):
    for v in _game(app_id)["steam_score"].values():
        assert v["total_count"] == v["positive_count"] + v["negative_count"]


REFERENCE_CASES = {  # app_id → (display, hidden_reason)
    1627720: (True, None),
    1091500: (True, None),
    730: (False, "before_sample_period"),
    578080: (True, None),
    9999003: (False, "too_few_after"),
    9999004: (False, "no_major_update"),
    9999005: (False, "before_sample_period"),
}


@pytest.mark.parametrize("app_id, expected", REFERENCE_CASES.items())
def test_reference_update_cases(app_id: int, expected: tuple):
    """기준 업데이트: 표시하는 경우와 숨기는 사유(3가지)가 mock에 모두 있다."""
    ref = _game(app_id)["reference_update"]
    assert (ref["display"], ref["hidden_reason"]) == expected


@pytest.mark.parametrize("app_id", READY_GAMES)
def test_reference_update_counts_match_reviews(app_id: int):
    """before_count + after_count = 표본 리뷰 수, 건수는 /reviews 항목의 작성 시각으로 센 값과 같다."""
    g = _game(app_id)
    ref = g["reference_update"]
    if ref["date"] is None:
        assert ref["before_count"] is None and ref["after_count"] is None
        return
    assert ref["before_count"] + ref["after_count"] == g["stats_sample"]["review_count"]
    date = datetime.fromisoformat(ref["date"])
    created = {i["review_id"]: datetime.fromisoformat(i["created_at"]) for i in _items(app_id)}
    # 라벨이 없는 리뷰는 /reviews에 없어서, 라벨 있는 리뷰만으로 센 값은 전체보다 작거나 같다
    assert sum(c >= date for c in created.values()) <= ref["after_count"]
    assert date <= datetime.fromisoformat(g["stats_sample"]["collected_at"])
    assert ref["display"] == (ref["hidden_reason"] is None)


def test_reference_update_shown_games_have_reviews_on_both_sides():
    ref = _game(1627720)["reference_update"]
    assert ref["before_count"] > 0 and ref["after_count"] >= MIN_AFTER_UPDATE_COUNT


def _overall(app_id: int) -> dict[str, dict]:
    return {a["aspect_id"]: a for a in _analysis(app_id)["aspects"]}


@pytest.mark.parametrize("app_id", READY_GAMES)
def test_strengths_and_cautions_follow_rule(app_id: int):
    """명세 3-2: 평가가 표본의 5%(올림)·최소 10건 이상, 장점은 긍정 > 부정, 주의는 부정 > 긍정. 각각 비율 높은 순 3개.

    동점은 평가 건수 많은 순 → aspect_id 순. 순서와 건수까지 analysis 전체 집계와 같아야 한다.
    """
    game = _game(app_id)
    sample = _analysis(app_id)["review_count"]
    min_count = max(10, math.ceil(sample * 5 / 100))
    cands = [{"aspect_id": k, **a["overall"]} for k, a in _overall(app_id).items()
             if a["overall"]["evaluated_count"] >= min_count]
    rate = lambda a, key: a[key] / a["evaluated_count"]
    strengths = sorted((a for a in cands if a["positive_count"] > a["negative_count"]),
                       key=lambda a: (-rate(a, "positive_count"), -a["evaluated_count"], a["aspect_id"]))[:3]
    cautions = sorted((a for a in cands if a["negative_count"] > a["positive_count"]),
                      key=lambda a: (-rate(a, "negative_count"), -a["evaluated_count"], a["aspect_id"]))[:3]
    pick = lambda xs, key: [(x["aspect_id"], x[key], x["evaluated_count"]) for x in xs]
    assert pick(game["strengths"], "positive_count") == pick(strengths, "positive_count")
    assert pick(game["cautions"], "negative_count") == pick(cautions, "negative_count")


@pytest.mark.parametrize("app_id", READY_GAMES)
def test_strengths_and_cautions_summary_and_median_match_analysis(app_id: int):
    """장점·주의의 summary·중앙값은 /analysis의 같은 속성 값과 같다."""
    overall = _overall(app_id)
    game = _game(app_id)
    for x in game["strengths"] + game["cautions"]:
        a = overall[x["aspect_id"]]
        assert x["summary"] == a["summary"] and x["summary"]
        assert x["playtime_median_minutes"] == a["playtime_median_minutes"], x["aspect_id"]


@pytest.mark.parametrize("app_id", READY_GAMES)
def test_representative_review_is_top_of_review_list(app_id: int):
    """대표 리뷰 = 같은 속성·감성으로 리뷰 목록을 열었을 때, 쓸 수 없는 리뷰(빈·중복·스팸)를 건너뛴 첫 리뷰.

    목록 자체는 중복을 빼지 않으므로, 선정 규칙(review_selection.usable_reviews)으로 건너뛸 리뷰를 정한다.
    """
    rows = {i["review_id"]: {"recommendationid": i["review_id"], "review": i["text"],
                             "timestamp_created": datetime.fromisoformat(i["created_at"]).timestamp()}
            for i in _items(app_id)}
    usable = {r["recommendationid"] for r in usable_reviews(rows.values())}
    game = _game(app_id)
    for key, sentiment in (("strengths", "positive"), ("cautions", "negative")):
        for x in game[key]:
            listed = _reviews(app_id, aspect_id=x["aspect_id"], sentiment=sentiment, page_size=100)["items"]
            top = next(i for i in listed if i["review_id"] in usable)
            rr = x["representative_review"]
            assert rr["review_id"] == top["review_id"], (key, x["aspect_id"])
            assert rr["evidence"] == top["evidence"] and rr["text"] == top["text"]


# ---------- 근거 구절 위치 (명세 1-10) ----------

@pytest.mark.parametrize("app_id", READY_GAMES)
def test_evidence_positions_slice_review_text(app_id: int):
    for item in _items(app_id):
        assert 1 <= len(item["evidence"]) <= 3
        for e in item["evidence"]:
            if e["start"] is not None:
                assert _js_slice(item["text"], e["start"], e["end"]) == e["text"]


def test_evidence_not_found_case_exists():
    """FE가 하이라이트 없는 경우를 확인할 수 있도록 9999003에 원문에 없는 근거 구절이 1건 있다."""
    missing = [e for i in _items(PATTERN_GAME) for e in i["evidence"] if e["start"] is None]
    assert len(missing) == 1 and missing[0]["end"] is None


# ---------- reviews (명세 3-4) ----------

def test_reviews_default_page():
    body = _reviews(aspect_id="tech")
    assert body["page"] == 1 and body["page_size"] == 3
    assert len(body["items"]) == 3
    assert all(item["aspect_id"] == "tech" and item["sentiment"] != "info" for item in body["items"])


def test_reviews_sorted_by_helpful_then_newest_then_review_id():
    items = _reviews(aspect_id="ops", page_size=100)["items"]
    keys = [(i["helpful_votes"], datetime.fromisoformat(i["created_at"]), int(i["review_id"])) for i in items]
    assert keys == sorted(keys, reverse=True)


def test_reviews_sorted_latest_by_newest_then_review_id():
    body = _reviews(aspect_id="ops", sort="latest", page_size=100)
    keys = [(datetime.fromisoformat(i["created_at"]), int(i["review_id"])) for i in body["items"]]
    assert keys == sorted(keys, reverse=True)
    assert body["total"] == _reviews(aspect_id="ops")["total"]  # 정렬만 다르고 대상은 같다


@pytest.mark.parametrize("sort", ["helpful", "latest"])
def test_reviews_pages_do_not_overlap(sort: str):
    """페이지를 넘겨도 같은 항목이 두 번 나오지 않고, 다 모으면 total과 같다."""
    total = _reviews(aspect_id="tech", sort=sort)["total"]
    seen = []
    for page in range(1, total // 10 + 2):
        seen += [i["review_id"] for i in _reviews(aspect_id="tech", sort=sort, page=page, page_size=10)["items"]]
    assert len(seen) == len(set(seen)) == total


def test_reviews_page_beyond_last_is_empty_not_error():
    body = _reviews(aspect_id="tech", page=999)
    assert body["items"] == [] and body["total"] > 0


def test_reviews_filters():
    neg = _reviews(aspect_id="tech", sentiment="negative", page_size=100)
    assert neg["items"] and all(i["sentiment"] == "negative" for i in neg["items"])
    b13 = _reviews(aspect_id="tech", bin_ids="b1,b3", page_size=100)
    assert {i["bin_id"] for i in b13["items"]} <= {"b1", "b3"}
    rec = _reviews(aspect_id="tech", recommended="true", page_size=100)
    assert rec["items"] and all(i["steam_recommended"] for i in rec["items"])


@pytest.mark.parametrize("app_id", SYNTHETIC_GAMES)
def test_reviews_info_only_when_asked(app_id: int):
    """기타(info)는 sentiment=info로만 나오고, 건수는 analysis의 info_count와 같다."""
    overall = _overall(app_id)["ui"]["overall"]
    info = _reviews(app_id, aspect_id="ui", sentiment="info", page_size=100)
    assert info["total"] == overall["info_count"] > 0
    assert all(i["sentiment"] == "info" for i in info["items"])
    assert _reviews(app_id, aspect_id="ui")["total"] == overall["evaluated_count"]


@pytest.mark.parametrize("params", [
    {}, {"recommended": "true"}, {"recommended": "false"}, {"sentiment": "negative"},
    {"bin_ids": "b2"}, {"sentiment": "positive", "recommended": "false", "bin_ids": "b1,b3"},
], ids=lambda p: ",".join(f"{k}={v}" for k, v in p.items()) or "none")
@pytest.mark.parametrize("app_id", [1627720, PATTERN_GAME])
def test_reviews_counts_exclude_only_own_filter(app_id: int, params: dict):
    """counts.sentiment = sentiment 빼고 나머지 조건, counts.recommended = recommended 빼고 나머지 조건 (명세 3-4)."""
    aspect = "control_combat"
    body = _reviews(app_id, aspect_id=aspect, **params)
    no_sentiment = {k: v for k, v in params.items() if k != "sentiment"}
    for s in ("positive", "neutral", "negative", "info"):
        assert body["counts"]["sentiment"][s] == _reviews(app_id, aspect_id=aspect, **no_sentiment, sentiment=s)["total"]
    no_rec = {k: v for k, v in params.items() if k != "recommended"}
    assert body["counts"]["recommended"]["recommended"] == _reviews(app_id, aspect_id=aspect, **no_rec, recommended="true")["total"]
    assert body["counts"]["recommended"]["not_recommended"] == _reviews(app_id, aspect_id=aspect, **no_rec, recommended="false")["total"]


@pytest.mark.parametrize("app_id", READY_GAMES)
def test_reviews_total_matches_analysis_counts(app_id: int):
    """total은 같은 조건의 집계 건수와 같다."""
    for aspect_id, a in _overall(app_id).items():
        o = a["overall"]
        assert _reviews(app_id, aspect_id=aspect_id)["total"] == o["evaluated_count"]
        assert _reviews(app_id, aspect_id=aspect_id, sentiment="negative")["total"] == o["negative_count"]
        for b in a["bins"]:
            assert _reviews(app_id, aspect_id=aspect_id, bin_ids=b["bin_id"])["total"] == b["evaluated_count"]


@pytest.mark.parametrize("params", [
    {},                                                    # aspect_id 없음
    {"aspect_id": "fun"},                                  # 옛 ID
    {"aspect_id": "other"},                                # 15개 밖 (v0.3에서 삭제)
    {"aspect_id": "tech", "sentiment": "mixed"},
    {"aspect_id": "tech", "bin_ids": "b4"},                # v0.3은 3구간
    {"aspect_id": "tech", "recommended": "maybe"},
    {"aspect_id": "tech", "page": 0},
    {"aspect_id": "tech", "page_size": 101},
    {"aspect_id": "tech", "sort": "oldest"},               # 없는 정렬
], ids=lambda p: ",".join(f"{k}={v}" for k, v in p.items()) or "no-aspect")
def test_reviews_invalid_params_are_422_in_error_format(params: dict):
    res = client.get("/api/games/578080/reviews", params=params)
    assert res.status_code == 422
    assert res.json()["error"]["code"] == "INVALID_PARAMETER"


def test_reviews_page_size_100_allowed():
    assert _reviews(aspect_id="tech", page_size=100)["page_size"] == 100


# ---------- analysis (명세 3-3) ----------

@pytest.mark.parametrize("app_id", READY_GAMES)
def test_analysis_bins_cover_all_playtime_without_gaps(app_id: int):
    """b1은 0분부터, 각 구간의 끝 = 다음 구간의 시작, b3은 상한 없음."""
    bins = _analysis(app_id)["bins"]
    assert [b["bin_id"] for b in bins] == ["b1", "b2", "b3"]
    assert bins[0]["min_minutes"] == 0
    assert bins[-1]["max_minutes_exclusive"] is None
    for prev, nxt in zip(bins, bins[1:]):
        assert prev["max_minutes_exclusive"] == nxt["min_minutes"]


@pytest.mark.parametrize("app_id", READY_GAMES)
def test_analysis_bins_split_reviews_into_thirds(app_id: int):
    """리뷰 수 3등분. 같은 값이 경계에 몰리면 조금 달라질 수 있어서 전체의 2%까지 차이를 허용한다."""
    body = _analysis(app_id)
    counts = [b["review_count"] for b in body["bins"]]
    assert max(counts) - min(counts) <= max(1, sum(counts) * 0.02), counts
    with_playtime = len({i["review_id"] for i in _items(app_id) if i["playtime_at_review_minutes"] is not None})
    assert sum(counts) <= body["review_count"]
    assert sum(counts) >= with_playtime  # 라벨 없는 리뷰도 구간에 센다


def _median_minutes(values: list[int]) -> int | None:
    """명세 1-6의 중앙값 규칙을 테스트에서 따로 계산 (가운데 값, 0.5는 올림)."""
    import math
    import statistics
    return math.floor(statistics.median(values) + 0.5) if values else None


@pytest.mark.parametrize("app_id", READY_GAMES)
def test_analysis_aspect_median_matches_reviews(app_id: int):
    """속성별 중앙값 = 그 속성을 평가한 리뷰 전체(긍정·보통·부정, 플레이타임 있는 것)의 중앙값."""
    items = [i for i in _items(app_id) if i["sentiment"] != "info"]
    for aspect_id, a in _overall(app_id).items():
        mine = [i for i in items if i["aspect_id"] == aspect_id]
        assert len(mine) == a["overall"]["evaluated_count"], aspect_id
        playtimes = [i["playtime_at_review_minutes"] for i in mine if i["playtime_at_review_minutes"] is not None]
        assert a["playtime_median_minutes"] == _median_minutes(playtimes), aspect_id


@pytest.mark.parametrize("app_id", READY_GAMES)
def test_analysis_bin_counts_add_up_to_overall(app_id: int):
    """구간 합 ≤ 전체. 차이는 플레이타임이 없는 리뷰뿐이다."""
    body = _analysis(app_id)
    assert [a["aspect_id"] for a in body["aspects"]] == list(ASPECTS)
    no_bin = [i for i in _items(app_id) if i["bin_id"] is None]
    for a in body["aspects"]:
        assert [b["bin_id"] for b in a["bins"]] == ["b1", "b2", "b3"]
        assert a["overall"]["evaluated_count"] == a["overall"]["positive_count"] + a["overall"]["neutral_count"] + a["overall"]["negative_count"]
        for key, sentiment in (("positive_count", "positive"), ("neutral_count", "neutral"),
                               ("negative_count", "negative"), ("info_count", "info")):
            missing = sum(i["aspect_id"] == a["aspect_id"] and i["sentiment"] == sentiment for i in no_bin)
            assert sum(b[key] for b in a["bins"]) + missing == a["overall"][key], (a["aspect_id"], key)


@pytest.mark.parametrize("app_id", READY_GAMES)
def test_analysis_bins_match_reviews(app_id: int):
    """/analysis와 /reviews는 같은 구간 기준을 쓴다."""
    ranges = {b["bin_id"]: b for b in _analysis(app_id)["bins"]}
    for item in _items(app_id):
        if item["bin_id"] is None:
            assert item["playtime_at_review_minutes"] is None
            continue
        b = ranges[item["bin_id"]]
        assert b["min_minutes"] <= item["playtime_at_review_minutes"]
        assert b["max_minutes_exclusive"] is None or item["playtime_at_review_minutes"] < b["max_minutes_exclusive"]


@pytest.mark.parametrize("app_id", READY_GAMES)
def test_analysis_summary_from_3_and_tags_from_10(app_id: int):
    """요약은 평가 3건 이상(AI 기준), 해시태그는 평가 10건 이상일 때만 있다 (2026-12-13). 태그는 각 쪽 0~2개, '#'으로 시작."""
    for a in _analysis(app_id)["aspects"]:
        n = a["overall"]["evaluated_count"]
        assert (a["summary"] is not None) == (n >= 3), a["aspect_id"]
        assert (a["tags"] is not None) == (n >= MIN_COUNT_FOR_TAGS), a["aspect_id"]
        if a["tags"]:
            for side in ("positive", "negative"):
                assert len(a["tags"][side]) <= 2 and all(t.startswith("#") for t in a["tags"][side])


def test_synthetic_game_has_missing_playtime_reviews():
    """플레이타임이 없는 리뷰(bin_id null)가 있어서 FE가 그 표시를 확인할 수 있다."""
    nulls = [i for i in _items(PATTERN_GAME) if i["playtime_at_review_minutes"] is None]
    assert nulls and all(i["bin_id"] is None for i in nulls)


def test_pattern_game_covers_count_levels():
    """9999003: 30건 이상(장점·주의 후보), 10~29건(요약·태그), 3~9건(요약만), 0건, 구간 하나만 10건 미만인 속성이 다 있다."""
    a = _overall(PATTERN_GAME)
    n = lambda k: a[k]["overall"]["evaluated_count"]
    assert n("art") >= 30 and a["art"]["summary"] and a["art"]["tags"]
    assert 10 <= n("price") < 30 and a["price"]["summary"] and a["price"]["tags"]
    assert 3 <= n("ops") < 10 and a["ops"]["summary"] and a["ops"]["tags"] is None
    assert n("multiplayer") == 0 and a["multiplayer"]["summary"] is None
    assert n("sound") >= 30 and min(b["evaluated_count"] for b in a["sound"]["bins"]) < 10
    assert len(_game(PATTERN_GAME)["cautions"]) == 1  # 부정이 더 많은 30건 이상 속성은 tech 하나


# ---------- situations (명세 3-5) ----------

@pytest.mark.parametrize("app_id", READY_GAMES)
def test_situations_groups(app_id: int):
    groups = client.get(f"/api/games/{app_id}/situations").json()["groups"]
    shown = _game(app_id)["reference_update"]["display"]
    # AI가 고른 세 묶음 + (기준 업데이트를 보여 줄 때만) 백엔드가 만드는 after_update
    assert [g["situation_id"] for g in groups] == ["beginner", "top_playtime", "refunded"] + (["after_update"] if shown else [])
    for g in groups:
        reviews = g["reviews"]
        assert g["review_count"] == len(reviews) <= 30
        if g["is_short"]:
            assert len(reviews) < 30
        # 최근 1년부터 1년씩 넓혀 뽑는다: 모든 리뷰가 수집 시각 기준 years_used년 안에 있다
        collected = datetime.fromisoformat(_game(app_id)["stats_sample"]["collected_at"]).timestamp()
        assert g["years_used"] >= 1
        assert all(collected - datetime.fromisoformat(r["created_at"]).timestamp() <= g["years_used"] * 365 * 86400
                   for r in reviews)
        keys = [(datetime.fromisoformat(r["created_at"]), int(r["review_id"])) for r in reviews]
        assert keys == sorted(keys, reverse=True)  # 최신순
        assert all(g["situation_id"] in r["situations"] for r in reviews)
        assert (g["threshold_minutes"] is not None) == (g["situation_id"] == "top_playtime")
        if g["situation_id"] == "after_update":
            continue  # 아래 test_situations_after_update
        for r in reviews:
            pt = r["playtime_at_review_minutes"]
            if g["situation_id"] == "beginner":
                assert pt is not None and pt < 120
            if g["situation_id"] == "top_playtime":
                assert pt is not None and pt >= g["threshold_minutes"]
            if g["situation_id"] == "refunded":
                assert r["refunded"]
            for a in r["aspects"]:
                for e in a["evidence"]:
                    if e["start"] is not None:
                        assert _js_slice(r["text"], e["start"], e["end"]) == e["text"]
        # top_aspects: 묶음 리뷰 중 그 속성을 평가한 리뷰 수 상위 3개
        evaluated = {code: sum(any(a["aspect_id"] == code and a["sentiment"] != "info" for a in r["aspects"])
                               for r in reviews) for code in ASPECTS}
        expected = sorted((c for c in ASPECTS if evaluated[c]), key=lambda c: (-evaluated[c], list(ASPECTS).index(c)))[:3]
        assert [(t["aspect_id"], t["review_count"]) for t in g["top_aspects"]] == [(c, evaluated[c]) for c in expected]


def test_situations_free_game_has_empty_refunded_group():
    groups = {g["situation_id"]: g for g in client.get("/api/games/9999004/situations").json()["groups"]}
    assert groups["refunded"]["reviews"] == [] and groups["refunded"]["is_short"]


def test_situations_beginner_refunded_badge():
    """입문자 묶음에 환불 리뷰가 있으면 situations에 refunded도 있다 (환불 배지 확인용)."""
    groups = {g["situation_id"]: g for g in client.get(f"/api/games/{PATTERN_GAME}/situations").json()["groups"]}
    both = [r for r in groups["beginner"]["reviews"] if r["refunded"]]
    assert both and all(r["situations"][:1] == ["beginner"] and "refunded" in r["situations"] for r in both)


# ---------- recommendations (명세 3-1) ----------

def _recommend(positive: str, negative: str) -> dict:
    res = client.get("/api/recommendations", params={"positive": positive, "negative": negative})
    assert res.status_code == 200, res.text
    return res.json()


def _expected_score(aspects: list[dict]) -> float:
    """점수식을 테스트 쪽에서 따로 계산한다. 10건 미만 속성은 50점 쪽으로 보정 (결정 2026-12-14)."""
    pos1, pos2, neg1, neg2 = aspects
    shrink = lambda score, a: 50 + (score - 50) * min(a["evaluated_count"] / 10, 1)
    pr = lambda a: shrink(100 * a["positive_count"] / a["evaluated_count"], a)
    ns = lambda a: shrink(100 - 100 * a["negative_count"] / a["evaluated_count"], a)
    return 0.3 * pr(pos1) + 0.2 * pr(pos2) + 0.3 * ns(neg1) + 0.2 * ns(neg2)


def test_recommendations_candidates_match_game_and_analysis():
    """추천 카드의 기본 정보·집계 = games 응답·analysis overall."""
    for c in _load(MOCKS_DIR / "recommendations.json"):
        game = _game(c["app_id"])
        for key in ("analysis_status", "last_published_at", "name_ko", "name_en", "image_url", "price", "genres", "play_modes"):
            assert c[key] == game[key], (c["app_id"], key)
        if c["analysis_status"] == "ready":
            overall = _overall(c["app_id"])
            for a in c["aspects"]:
                for key in ("positive_count", "neutral_count", "negative_count", "evaluated_count"):
                    assert a[key] == overall[a["aspect_id"]]["overall"][key], (c["app_id"], a["aspect_id"], key)
        if c["aspects"] is not None:
            assert [a["aspect_id"] for a in c["aspects"]] == list(ASPECTS)


def test_recommendations_overall_only_counts_match_game_strengths_cautions():
    counts = {a["aspect_id"]: a for a in next(
        c for c in _load(MOCKS_DIR / "recommendations.json") if c["app_id"] == OVERALL_ONLY_GAME)["aspects"]}
    game = _game(OVERALL_ONLY_GAME)
    for s in game["strengths"]:
        assert (counts[s["aspect_id"]]["positive_count"], counts[s["aspect_id"]]["evaluated_count"]) == (s["positive_count"], s["evaluated_count"])
    for c in game["cautions"]:
        assert (counts[c["aspect_id"]]["negative_count"], counts[c["aspect_id"]]["evaluated_count"]) == (c["negative_count"], c["evaluated_count"])


@pytest.mark.parametrize("positive, negative", [
    ("art,content", "tech,price"),
    ("story,control_combat", "tech,price"),
    ("difficulty,world", "multiplayer,ops"),
])
def test_recommendations_scores_and_ranks(positive: str, negative: str):
    body = _recommend(positive, negative)
    items = body["items"]
    assert body["total"] == len(items)

    # v0.3: 분석 전 게임도 목록에 있고, 순위·점수·속성은 null
    not_analyzed = next(i for i in items if i["app_id"] == NOT_ANALYZED_GAME)
    assert (not_analyzed["rank"], not_analyzed["score"], not_analyzed["aspects"]) == (None, None, None)

    selected = positive.split(",") + negative.split(",")
    ranked = [i for i in items if i["rank"] is not None]
    unranked = [i for i in items if i["rank"] is None]
    assert items == ranked + unranked  # 순위 있는 게임이 먼저
    assert [i["rank"] for i in ranked] == list(range(1, len(ranked) + 1))
    assert [i["app_id"] for i in unranked] == sorted(i["app_id"] for i in unranked)
    for i in items:
        if i["aspects"] is None:
            continue
        assert [a["aspect_id"] for a in i["aspects"]] == selected  # 선택 순서 그대로 4개
        has_zero = any(a["evaluated_count"] == 0 for a in i["aspects"])
        assert (i["score"] is None) == has_zero == (i["rank"] is None)
        if i["score"] is not None:
            assert i["score"] == round(_expected_score(i["aspects"]), 1)
    scores = [(-_expected_score(i["aspects"]), i["app_id"]) for i in ranked]
    assert scores == sorted(scores)  # 점수 내림차순, 동점이면 app_id 순


def _counts(pos: int, neu: int, neg: int) -> dict:
    return {"positive_count": pos, "neutral_count": neu, "negative_count": neg, "evaluated_count": pos + neu + neg}


def test_recommendation_score_shrinks_small_samples():
    """FE 예시 (2026-12-14): 가중치 0.3 속성은 15점에서 시작해 10건까지 긍정 1건당 +1.5, 부정 1건당 −1.5."""
    from backend.services.recommendations import _score
    full = _counts(20, 0, 0)       # 다른 세 속성: 10건 이상, 선호면 긍정률 100%
    clean = _counts(0, 20, 0)      # 비선호용: 부정 0% → 100점
    base = 0.2 * 100 + 0.3 * 100 + 0.2 * 100  # 나머지 세 속성 기여 = 70
    assert _score([_counts(1, 0, 0), full, clean, clean]) == pytest.approx(base + 16.5)  # 1건 긍정: 15 + 1.5
    assert _score([_counts(0, 0, 1), full, clean, clean]) == pytest.approx(base + 13.5)  # 1건 부정: 15 − 1.5
    assert _score([_counts(10, 0, 0), full, clean, clean]) == pytest.approx(base + 30)   # 10건부터 기존 식 그대로
    assert _score([_counts(0, 0, 0), full, clean, clean]) is None                         # 0건은 점수 없음


def test_recommendations_last_published_at_matches_game():
    for i in _recommend("art,content", "tech,price")["items"]:
        assert i["last_published_at"] == _game(i["app_id"])["last_published_at"]


def test_recommendations_give_varied_ranks_with_synthetic_games():
    items = _recommend("story,art", "tech,price")["items"]
    assert len([i for i in items if i["rank"] is not None]) >= 4
    # 싱글플레이 게임은 multiplayer 평가가 0건 → 비선호로 고르면 순위 null
    items = _recommend("story,art", "multiplayer,price")["items"]
    assert next(i for i in items if i["app_id"] == PATTERN_GAME)["rank"] is None


@pytest.mark.parametrize("params", [
    {"negative": "tech,price"},                           # positive 없음
    {"positive": "art", "negative": "tech,price"},        # 1개
    {"positive": "art,content,story", "negative": "tech,price"},
    {"positive": "art,fun", "negative": "tech,price"},    # 옛 ID
    {"positive": "art,other", "negative": "tech,price"},  # 15개 밖
    {"positive": "art,art", "negative": "tech,price"},    # 같은 쪽 중복
    {"positive": "art,tech", "negative": "tech,price"},   # 양쪽 선택 (확정: 422)
], ids=lambda p: "&".join(f"{k}={v}" for k, v in p.items()))
def test_recommendations_invalid_params_are_422(params: dict):
    res = client.get("/api/recommendations", params=params)
    assert res.status_code == 422
    assert res.json()["error"]["code"] == "INVALID_PARAMETER"


# ---------- update-requests · admin ----------

@pytest.fixture
def fresh_requests():
    """POST가 메모리의 요청 목록을 바꾸므로, 테스트마다 파일의 시작 상태로 되돌린다."""
    repository.reset_update_requests()
    yield
    repository.reset_update_requests()


def _open_request_ids(app_id: int) -> list[str]:
    return [r["request_id"] for r in _load(MOCKS_DIR / "admin/update-requests.json")
            if r["app_id"] == app_id and r["status"] in ("pending", "progress")]


def test_seed_has_at_most_one_open_request_per_game():
    """서버가 같은 게임의 미처리 요청 중복을 막으므로, 시작 데이터도 그 규칙을 지켜야 한다."""
    for app_id in {r["app_id"] for r in _load(MOCKS_DIR / "admin/update-requests.json")}:
        assert len(_open_request_ids(app_id)) <= 1, app_id


def test_post_update_request_creates_new(fresh_requests):
    assert _open_request_ids(OVERALL_ONLY_GAME) == []  # 이 테스트의 전제
    before = client.get("/api/admin/game-updates").json()["kpi"]["open_request_count"]

    res = client.post(f"/api/games/{OVERALL_ONLY_GAME}/update-requests")
    assert res.status_code == 201
    body = res.json()
    assert body["is_duplicate"] is False and body["status"] == "pending" and body["request_id"]
    assert body["requested_at"].endswith("+09:00")

    # 관리자 화면에 바로 보인다
    listed = client.get("/api/admin/update-requests", params={"q": str(OVERALL_ONLY_GAME), "status": "pending"}).json()
    assert body["request_id"] in [i["request_id"] for i in listed["items"]]
    assert client.get("/api/admin/game-updates").json()["kpi"]["open_request_count"] == before + 1

    # 같은 게임에 다시 요청하면 중복
    again = client.post(f"/api/games/{OVERALL_ONLY_GAME}/update-requests")
    assert again.status_code == 200 and again.json()["is_duplicate"] is True


def test_post_update_request_duplicate_hides_request_id(fresh_requests):
    assert _open_request_ids(578080)  # 이 테스트의 전제: 미처리 요청이 있음
    res = client.post("/api/games/578080/update-requests")
    assert res.status_code == 200
    body = res.json()
    assert body["is_duplicate"] is True and body["request_id"] is None
    assert client.get("/api/admin/update-requests").json()["total"] == len(_load(MOCKS_DIR / "admin/update-requests.json"))


def test_post_update_request_unknown_game_is_404(fresh_requests):
    res = client.post("/api/games/12345/update-requests")
    assert res.status_code == 404
    assert res.json()["error"]["code"] == "GAME_NOT_FOUND"


def test_admin_game_updates_kpi_ignores_filters(fresh_requests):
    full = client.get("/api/admin/game-updates").json()
    filtered = client.get("/api/admin/game-updates", params={"result": "failed", "q": "lies"}).json()
    assert filtered["kpi"] == full["kpi"]
    assert full["kpi"]["managed_game_count"] == len(full["items"])
    assert full["kpi"]["failed_game_count"] == sum(i["last_run_result"] == "failed" for i in full["items"])
    assert full["kpi"]["open_request_count"] == sum(i["open_request_count"] for i in full["items"])
    assert [i["app_id"] for i in filtered["items"]] == [1627720]


def test_admin_game_updates_match_games(fresh_requests):
    for i in client.get("/api/admin/game-updates").json()["items"]:
        game = client.get(f"/api/games/{i['app_id']}").json()
        assert (i["name_ko"], i["last_published_at"]) == (game["name_ko"], game["last_published_at"])
        assert len(i["recent_runs"]) <= 3
        if i["recent_runs"]:
            assert i["recent_runs"][0]["result"] == i["last_run_result"]
        else:
            assert i["last_run_result"] is None


def test_admin_update_requests_sorted_paged_filtered(fresh_requests):
    total = client.get("/api/admin/update-requests").json()["total"]
    seen = []
    for page in (1, 2, 3):
        seen += client.get("/api/admin/update-requests", params={"page": page, "page_size": 3}).json()["items"]
    assert len(seen) == total == len({i["request_id"] for i in seen})
    times = [i["requested_at"] for i in seen]
    assert times == sorted(times, reverse=True)
    done = client.get("/api/admin/update-requests", params={"status": "done"}).json()["items"]
    assert done and all(i["status"] == "done" for i in done)
    assert client.get("/api/admin/update-requests", params={"status": "closed"}).status_code == 422




@pytest.mark.parametrize("app_id", [1627720, 1091500, 578080])
def test_situations_after_update(app_id: int):
    """네 번째 묶음: 통계 표본에서 기준 업데이트 이후 리뷰를 최신순으로 최대 30건."""
    game = _game(app_id)
    groups = client.get(f"/api/games/{app_id}/situations").json()["groups"]
    g = groups[-1]
    assert g["situation_id"] == "after_update"
    date = datetime.fromisoformat(game["reference_update"]["date"])
    assert g["review_count"] == len(g["reviews"]) == min(30, game["reference_update"]["after_count"])
    assert g["years_used"] == game["stats_sample"]["years_used"] and g["threshold_minutes"] is None
    assert all(datetime.fromisoformat(r["created_at"]) >= date and r["situations"] == ["after_update"] for r in g["reviews"])
    # 표본에서 가장 최근 리뷰부터 담는다: 첫 리뷰는 /reviews의 어떤 리뷰보다 같거나 최신이다
    latest = max(datetime.fromisoformat(i["created_at"]) for i in _items(app_id))
    assert datetime.fromisoformat(g["reviews"][0]["created_at"]) >= latest


@pytest.mark.parametrize("app_id", [730, 9999003, 9999004, 9999005])
def test_situations_have_no_after_update_when_hidden(app_id: int):
    groups = client.get(f"/api/games/{app_id}/situations").json()["groups"]
    assert "after_update" not in [g["situation_id"] for g in groups]
