"""mock JSON이 명세(schemas)와 맞는지, API가 명세대로 응답하는지 검사한다.

실행: 저장소 최상위에서 `pytest`
"""

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pydantic import TypeAdapter

from backend.config import MOCKS_DIR
from backend.constants import ASPECTS
from backend.main import app
from backend.schemas.game import BeginnerGuide, Complaints, GameAnalysis, GameDetail
from backend.schemas.review import ReviewItem

client = TestClient(app)

# mock 파일 종류 → 검사할 모양. 새 API의 schema를 만들면 여기에 한 줄씩 추가한다.
# reviews.json은 응답 하나가 아니라 "검색 대상 항목 목록"이라 list[ReviewItem]
MOCK_SCHEMAS = {
    "games/*/game.json": GameDetail,
    "games/*/complaints.json": Complaints,
    "games/*/beginner-guide.json": BeginnerGuide,
    "games/*/analysis.json": GameAnalysis,
    "games/*/reviews.json": list[ReviewItem],
}

# game.json과 상태를 맞춰야 하는 게임별 mock 파일. 새 API를 만들면 여기에 추가한다.
GAME_SUB_MOCKS = ["complaints.json", "beginner-guide.json", "analysis.json"]

GAME_DIRS = sorted(p.parent for p in MOCKS_DIR.glob("games/*/game.json"))


def _mock_files() -> list:
    return [
        pytest.param(path, model, id=str(path.relative_to(MOCKS_DIR)))
        for pattern, model in MOCK_SCHEMAS.items()
        for path in sorted(MOCKS_DIR.glob(pattern))
    ]


def _load(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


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


# ---------- API 응답 검사 ----------

READY_GAMES = [578080, 1627720]  # 실데이터 기반 게임
OVERALL_ONLY_GAME = 9999001  # 상태 테스트용 가짜 게임
NOT_ANALYZED_GAME = 9999002  # 상태 테스트용 가짜 게임
NOT_READY_GAMES = [OVERALL_ONLY_GAME, NOT_ANALYZED_GAME]


@pytest.mark.parametrize("app_id", READY_GAMES + NOT_READY_GAMES)
def test_get_game_ok(app_id: int):
    res = client.get(f"/api/games/{app_id}")
    assert res.status_code == 200
    assert res.json()["app_id"] == app_id


def test_overall_only_game_has_full_detail():
    """명세 1-7: overall_only여도 games는 전체 필드를 준다."""
    body = client.get(f"/api/games/{OVERALL_ONLY_GAME}").json()
    assert body["analysis_status"] == "overall_only"
    assert body["strengths"] and body["cautions"] and body["helpful_reviews"]
    assert body["last_published_at"] is not None


def test_not_analyzed_game_has_basic_info_only():
    """명세 1-7: not_analyzed면 기본 정보만, 분석 필드는 null."""
    body = client.get(f"/api/games/{NOT_ANALYZED_GAME}").json()
    assert body["analysis_status"] == "not_analyzed"
    assert body["name_ko"] and body["price"]
    for key in ("strengths", "cautions", "helpful_reviews", "last_published_at", "headline", "description"):
        assert body[key] is None, key


@pytest.mark.parametrize("app_id", NOT_READY_GAMES)
@pytest.mark.parametrize("path, null_fields", [
    ("complaints", ["top"]),
    ("beginner-guide", ["review_count", "aspects"]),
    ("analysis", ["bins", "aspects"]),
])
def test_not_ready_game_data_fields_are_null(app_id: int, path: str, null_fields: list[str]):
    """명세 1-7: overall_only / not_analyzed면 데이터 필드는 []가 아니라 null."""
    res = client.get(f"/api/games/{app_id}/{path}")
    assert res.status_code == 200
    for key in null_fields:
        assert res.json()[key] is None, key


@pytest.mark.parametrize("app_id", NOT_READY_GAMES)
def test_not_ready_game_reviews_are_empty(app_id: int):
    body = client.get(f"/api/games/{app_id}/reviews", params={"aspect_id": "art"}).json()
    assert body["total"] == 0 and body["items"] == []


@pytest.mark.parametrize("url", [
    "/api/games/12345",
    "/api/games/12345/complaints",
    "/api/games/12345/beginner-guide",
    "/api/games/12345/analysis",
    "/api/games/12345/reviews?aspect_id=tech",
])
def test_not_found_uses_error_format(url: str):
    res = client.get(url)
    assert res.status_code == 404
    assert res.json() == {"error": {"code": "GAME_NOT_FOUND", "message": "게임을 찾을 수 없어요."}}


@pytest.mark.parametrize("app_id", READY_GAMES)
def test_complaints_ready_has_top(app_id: int):
    top = client.get(f"/api/games/{app_id}/complaints").json()["top"]
    assert [t["rank"] for t in top] == list(range(1, len(top) + 1))
    assert len(top) <= 5


def test_get_game_non_number_is_422():
    assert client.get("/api/games/abc").status_code == 422


# ---------- beginner-guide ----------

@pytest.mark.parametrize("app_id", READY_GAMES)
def test_beginner_guide_ready_has_all_15_aspects_in_order(app_id: int):
    body = client.get(f"/api/games/{app_id}/beginner-guide").json()
    assert [a["aspect_id"] for a in body["aspects"]] == list(ASPECTS)
    for a in body["aspects"]:
        assert a["evaluated_count"] == a["positive_count"] + a["neutral_count"] + a["negative_count"]


def test_beginner_guide_keeps_query_condition_when_not_ready():
    """max_playtime_exclusive는 데이터가 아니라 조회 조건이라 null로 두지 않는다."""
    body = client.get(f"/api/games/{OVERALL_ONLY_GAME}/beginner-guide").json()
    assert body["max_playtime_exclusive"] == 120


# ---------- reviews ----------

def _reviews(app_id: int = 578080, **params) -> dict:
    res = client.get(f"/api/games/{app_id}/reviews", params=params)
    assert res.status_code == 200, res.text
    return res.json()


def test_reviews_default_page():
    body = _reviews(aspect_id="tech")
    assert body["page"] == 1 and body["page_size"] == 3
    assert len(body["items"]) == 3
    assert all(item["aspect_id"] == "tech" for item in body["items"])


def test_reviews_sorted_by_helpful_then_review_id():
    items = _reviews(aspect_id="ops", page_size=50)["items"]
    keys = [(i["helpful_votes"], int(i["review_id"])) for i in items]
    assert keys == sorted(keys, reverse=True)


def test_reviews_pages_do_not_overlap():
    """페이지를 넘겨도 같은 항목이 두 번 나오지 않고, 다 모으면 total과 같다."""
    total = _reviews(aspect_id="tech")["total"]
    seen = []
    for page in range(1, total // 10 + 2):
        seen += [i["review_id"] for i in _reviews(aspect_id="tech", page=page, page_size=10)["items"]]
    assert len(seen) == len(set(seen)) == total


def test_reviews_page_beyond_last_is_empty_not_error():
    body = _reviews(aspect_id="tech", page=999)
    assert body["items"] == [] and body["total"] > 0


def test_reviews_filters():
    neg = _reviews(aspect_id="tech", sentiment="negative", page_size=50)
    assert all(i["sentiment"] == "negative" for i in neg["items"])
    b13 = _reviews(aspect_id="tech", bin_ids="b1,b3", page_size=50)
    assert {i["bin_id"] for i in b13["items"]} <= {"b1", "b3"}


@pytest.mark.parametrize("app_id", READY_GAMES)
def test_reviews_total_matches_complaints_counts(app_id: int):
    """명세 3-6: total은 같은 조건의 집계 건수와 같다."""
    for t in client.get(f"/api/games/{app_id}/complaints").json()["top"]:
        assert _reviews(app_id, aspect_id=t["aspect_id"], sentiment="negative")["total"] == t["negative_count"]
        assert _reviews(app_id, aspect_id=t["aspect_id"])["total"] == t["evaluated_count"]


@pytest.mark.parametrize("app_id", READY_GAMES)
def test_reviews_total_matches_beginner_guide_counts(app_id: int):
    for a in client.get(f"/api/games/{app_id}/beginner-guide").json()["aspects"]:
        assert _reviews(app_id, aspect_id=a["aspect_id"], max_playtime_exclusive=120)["total"] == a["evaluated_count"]


@pytest.mark.parametrize("params", [
    {},                                                    # aspect_id 없음
    {"aspect_id": "fun"},                                  # 옛 ID
    {"aspect_id": "other"},                                # 15개 밖
    {"aspect_id": "tech", "sentiment": "info"},            # info는 목록에 없음
    {"aspect_id": "tech", "bin_ids": "b5"},
    {"aspect_id": "tech", "max_playtime_exclusive": 60},
    {"aspect_id": "tech", "bin_ids": "b1", "max_playtime_exclusive": 120},
    {"aspect_id": "tech", "page": 0},
    {"aspect_id": "tech", "page_size": 51},
], ids=lambda p: ",".join(f"{k}={v}" for k, v in p.items()) or "no-aspect")
def test_reviews_invalid_params_are_422_in_error_format(params: dict):
    res = client.get("/api/games/578080/reviews", params=params)
    assert res.status_code == 422
    assert res.json()["error"]["code"] == "INVALID_PARAMETER"


# ---------- analysis ----------

def _analysis(app_id: int) -> dict:
    res = client.get(f"/api/games/{app_id}/analysis")
    assert res.status_code == 200
    return res.json()


@pytest.mark.parametrize("app_id", READY_GAMES)
def test_analysis_bins_cover_all_playtime_without_gaps(app_id: int):
    """b1은 0분부터, 각 구간의 끝 = 다음 구간의 시작, b4는 상한 없음."""
    bins = _analysis(app_id)["bins"]
    assert [b["bin_id"] for b in bins] == ["b1", "b2", "b3", "b4"]
    assert bins[0]["min_minutes"] == 0
    assert bins[-1]["max_minutes_exclusive"] is None
    for prev, nxt in zip(bins, bins[1:]):
        assert prev["max_minutes_exclusive"] == nxt["min_minutes"]


@pytest.mark.parametrize("app_id", READY_GAMES)
def test_analysis_bin_counts_add_up_to_overall(app_id: int):
    body = _analysis(app_id)
    assert [a["aspect_id"] for a in body["aspects"]] == list(ASPECTS)
    for a in body["aspects"]:
        assert [b["bin_id"] for b in a["bins"]] == ["b1", "b2", "b3", "b4"]
        for key in ("positive_count", "neutral_count", "negative_count", "evaluated_count", "info_count"):
            assert sum(b[key] for b in a["bins"]) == a["overall"][key], (a["aspect_id"], key)


@pytest.mark.parametrize("app_id", READY_GAMES)
def test_analysis_overall_matches_complaints(app_id: int):
    overall = {a["aspect_id"]: a["overall"] for a in _analysis(app_id)["aspects"]}
    for t in client.get(f"/api/games/{app_id}/complaints").json()["top"]:
        assert overall[t["aspect_id"]]["negative_count"] == t["negative_count"]
        assert overall[t["aspect_id"]]["evaluated_count"] == t["evaluated_count"]


@pytest.mark.parametrize("app_id", READY_GAMES)
def test_analysis_bins_match_reviews(app_id: int):
    """명세 3-5: /analysis와 /reviews는 같은 구간 기준을 쓴다."""
    body = _analysis(app_id)
    ranges = {b["bin_id"]: b for b in body["bins"]}
    for item in _load(MOCKS_DIR / "games" / str(app_id) / "reviews.json"):
        b = ranges[item["bin_id"]]
        assert b["min_minutes"] <= item["playtime_at_review_minutes"]
        assert b["max_minutes_exclusive"] is None or item["playtime_at_review_minutes"] < b["max_minutes_exclusive"]
    for a in body["aspects"]:
        for b in a["bins"]:
            total = _reviews(app_id, aspect_id=a["aspect_id"], bin_ids=b["bin_id"])["total"]
            assert total == b["evaluated_count"], (a["aspect_id"], b["bin_id"])


@pytest.mark.parametrize("app_id", READY_GAMES)
def test_cautions_are_complaints_top3(app_id: int):
    """주의(cautions) = 불만 TOP 5의 앞 3개 (팀 협의 전 임시 규칙). 순서와 건수까지 같아야 한다."""
    cautions = client.get(f"/api/games/{app_id}").json()["cautions"]
    top = client.get(f"/api/games/{app_id}/complaints").json()["top"]
    pick = lambda xs: [(x["aspect_id"], x["negative_count"], x["evaluated_count"]) for x in xs]
    assert pick(cautions) == pick(top[:3])
