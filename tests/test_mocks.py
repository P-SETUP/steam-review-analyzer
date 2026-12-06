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

@pytest.mark.parametrize("app_id", [578080, 1627720])
def test_get_game_ok(app_id: int):
    res = client.get(f"/api/games/{app_id}")
    assert res.status_code == 200
    assert res.json()["app_id"] == app_id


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


def test_complaints_ready_has_top():
    top = client.get("/api/games/578080/complaints").json()["top"]
    assert [t["rank"] for t in top] == list(range(1, len(top) + 1))
    assert len(top) <= 5


def test_complaints_overall_only_top_is_null():
    """overall_only면 top은 []가 아니라 null (명세 1-7)."""
    res = client.get("/api/games/1627720/complaints")
    assert res.status_code == 200
    assert res.json()["top"] is None


def test_get_game_non_number_is_422():
    assert client.get("/api/games/abc").status_code == 422


# ---------- beginner-guide ----------

def test_beginner_guide_ready_has_all_15_aspects_in_order():
    body = client.get("/api/games/578080/beginner-guide").json()
    assert [a["aspect_id"] for a in body["aspects"]] == list(ASPECTS)
    for a in body["aspects"]:
        assert a["evaluated_count"] == a["positive_count"] + a["neutral_count"] + a["negative_count"]


def test_beginner_guide_overall_only_data_is_null():
    body = client.get("/api/games/1627720/beginner-guide").json()
    assert body["review_count"] is None and body["aspects"] is None
    assert body["max_playtime_exclusive"] == 120


# ---------- reviews ----------

def _reviews(**params) -> dict:
    res = client.get("/api/games/578080/reviews", params=params)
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


def test_reviews_total_matches_complaints_counts():
    """명세 3-6: total은 같은 조건의 집계 건수와 같다."""
    for t in client.get("/api/games/578080/complaints").json()["top"]:
        assert _reviews(aspect_id=t["aspect_id"], sentiment="negative")["total"] == t["negative_count"]
        assert _reviews(aspect_id=t["aspect_id"])["total"] == t["evaluated_count"]


def test_reviews_total_matches_beginner_guide_counts():
    for a in client.get("/api/games/578080/beginner-guide").json()["aspects"]:
        assert _reviews(aspect_id=a["aspect_id"], max_playtime_exclusive=120)["total"] == a["evaluated_count"]


def test_reviews_overall_only_is_empty():
    res = client.get("/api/games/1627720/reviews", params={"aspect_id": "story"})
    assert res.json()["total"] == 0 and res.json()["items"] == []
    assert res.json()["analysis_status"] == "overall_only"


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

def _analysis(app_id: int = 578080) -> dict:
    res = client.get(f"/api/games/{app_id}/analysis")
    assert res.status_code == 200
    return res.json()


def test_analysis_bins_cover_all_playtime_without_gaps():
    """b1은 0분부터, 각 구간의 끝 = 다음 구간의 시작, b4는 상한 없음."""
    bins = _analysis()["bins"]
    assert [b["bin_id"] for b in bins] == ["b1", "b2", "b3", "b4"]
    assert bins[0]["min_minutes"] == 0
    assert bins[-1]["max_minutes_exclusive"] is None
    for prev, nxt in zip(bins, bins[1:]):
        assert prev["max_minutes_exclusive"] == nxt["min_minutes"]


def test_analysis_bin_counts_add_up_to_overall():
    body = _analysis()
    assert [a["aspect_id"] for a in body["aspects"]] == list(ASPECTS)
    for a in body["aspects"]:
        assert [b["bin_id"] for b in a["bins"]] == ["b1", "b2", "b3", "b4"]
        for key in ("positive_count", "neutral_count", "negative_count", "evaluated_count", "info_count"):
            assert sum(b[key] for b in a["bins"]) == a["overall"][key], (a["aspect_id"], key)


def test_analysis_overall_matches_complaints():
    overall = {a["aspect_id"]: a["overall"] for a in _analysis()["aspects"]}
    for t in client.get("/api/games/578080/complaints").json()["top"]:
        assert overall[t["aspect_id"]]["negative_count"] == t["negative_count"]
        assert overall[t["aspect_id"]]["evaluated_count"] == t["evaluated_count"]


def test_analysis_bins_match_reviews():
    """명세 3-5: /analysis와 /reviews는 같은 구간 기준을 쓴다."""
    body = _analysis()
    ranges = {b["bin_id"]: b for b in body["bins"]}
    for item in _load(MOCKS_DIR / "games/578080/reviews.json"):
        b = ranges[item["bin_id"]]
        assert b["min_minutes"] <= item["playtime_at_review_minutes"]
        assert b["max_minutes_exclusive"] is None or item["playtime_at_review_minutes"] < b["max_minutes_exclusive"]
    for a in body["aspects"]:
        for b in a["bins"]:
            total = _reviews(aspect_id=a["aspect_id"], bin_ids=b["bin_id"])["total"]
            assert total == b["evaluated_count"], (a["aspect_id"], b["bin_id"])


def test_analysis_overall_only_data_is_null():
    body = _analysis(1627720)
    assert body["bins"] is None and body["aspects"] is None
