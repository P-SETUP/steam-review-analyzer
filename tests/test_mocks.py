"""mock JSON이 명세(schemas)와 맞는지, API가 명세대로 응답하는지 검사한다.

실행: 저장소 최상위에서 `pytest`
"""

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pydantic import TypeAdapter

from backend import repository
from backend.config import MOCKS_DIR
from backend.constants import ASPECTS
from backend.main import app
from backend.schemas.admin import GameUpdateRecord, UpdateRequest
from backend.schemas.game import BeginnerGuide, Complaints, GameAnalysis, GameDetail
from backend.schemas.recommendation import RecommendationCandidate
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
    "recommendations.json": list[RecommendationCandidate],
    "admin/game-updates.json": list[GameUpdateRecord],
    "admin/update-requests.json": list[UpdateRequest],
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

REAL_GAMES = [578080, 1627720]  # 실데이터 기반 게임
SYNTHETIC_GAMES = [9999003, 9999004, 9999005]  # 화면 확인용 가짜 ready 게임 (scripts/synthetic_games.py)
READY_GAMES = REAL_GAMES + SYNTHETIC_GAMES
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


def test_reviews_sorted_by_helpful_then_newest_then_review_id():
    from datetime import datetime
    items = _reviews(aspect_id="ops", page_size=50)["items"]
    keys = [(i["helpful_votes"], datetime.fromisoformat(i["created_at"]), int(i["review_id"])) for i in items]
    assert keys == sorted(keys, reverse=True)


def test_reviews_sorted_latest_by_newest_then_review_id():
    """명세 3-6 v0.2: sort=latest는 작성 시각 최신순 → review_id 큰 순."""
    from datetime import datetime
    body = _reviews(aspect_id="ops", sort="latest", page_size=50)
    keys = [(datetime.fromisoformat(i["created_at"]), int(i["review_id"])) for i in body["items"]]
    assert keys == sorted(keys, reverse=True)
    # 정렬만 다르고 대상은 같다
    assert body["total"] == _reviews(aspect_id="ops")["total"]


def test_reviews_latest_pages_do_not_overlap():
    total = _reviews(aspect_id="tech", sort="latest")["total"]
    seen = []
    for page in range(1, total // 10 + 2):
        seen += [i["review_id"] for i in _reviews(aspect_id="tech", sort="latest", page=page, page_size=10)["items"]]
    assert len(seen) == len(set(seen)) == total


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
    {"aspect_id": "tech", "sort": "oldest"},               # 없는 정렬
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
def test_analysis_bins_split_reviews_into_quarters(app_id: int):
    """명세 3-5 v0.2: 리뷰 수 4등분(사분위). 구간별 리뷰 수가 거의 같고, b2/b3 경계(Q2) = 전체 중앙값.

    같은 플레이타임 값이 경계에 몰리면 조금 달라질 수 있어서 전체의 2%까지 차이를 허용한다.
    """
    body = _analysis(app_id)
    counts = [b["review_count"] for b in body["bins"]]
    assert max(counts) - min(counts) <= max(1, sum(counts) * 0.02), counts
    assert body["bins"][1]["max_minutes_exclusive"] == body["playtime_median_minutes"]


def _median_minutes(values: list[int]) -> int | None:
    """명세 1-6의 중앙값 규칙을 테스트에서 따로 계산 (가운데 값, 0.5는 올림)."""
    import math
    import statistics
    return math.floor(statistics.median(values) + 0.5) if values else None


@pytest.mark.parametrize("app_id", READY_GAMES)
def test_analysis_aspect_median_matches_reviews(app_id: int):
    """속성별 중앙값 = 그 속성을 평가한 리뷰 전체(긍정·보통·부정) = 같은 속성 /reviews 항목 전체의 플레이타임 중앙값.

    info만 있는 리뷰는 /reviews에 나오지 않으므로, 이 비교로 info 제외까지 함께 확인된다.
    """
    items = _load(MOCKS_DIR / "games" / str(app_id) / "reviews.json")
    for a in _analysis(app_id)["aspects"]:
        playtimes = [i["playtime_at_review_minutes"] for i in items if i["aspect_id"] == a["aspect_id"]]
        assert len(playtimes) == a["overall"]["evaluated_count"], a["aspect_id"]  # 평가자 수 = 평가 건수
        assert a["playtime_median_minutes"] == _median_minutes(playtimes), a["aspect_id"]


@pytest.mark.parametrize("app_id", READY_GAMES)
def test_strengths_and_cautions_median_matches_analysis(app_id: int):
    """홈의 장점·주의 중앙값은 /analysis의 같은 속성 값과 같다 (같은 함수로 계산)."""
    medians = {a["aspect_id"]: a["playtime_median_minutes"] for a in _analysis(app_id)["aspects"]}
    game = client.get(f"/api/games/{app_id}").json()
    for x in game["strengths"] + game["cautions"]:
        assert x["playtime_median_minutes"] == medians[x["aspect_id"]], x["aspect_id"]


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


@pytest.mark.parametrize("app_id", READY_GAMES)
def test_strengths_follow_interim_rule(app_id: int):
    """장점 = 주의에 없는 속성 중 긍정률 상위 3개, 평가 10건 이상 (v21 3-2 임시 규칙).

    동점은 평가 건수 많은 순 → aspect_id 순. 순서와 건수까지 analysis 전체 집계와 같아야 한다.
    """
    game = client.get(f"/api/games/{app_id}").json()
    excluded = {c["aspect_id"] for c in game["cautions"]}
    cands = [{"aspect_id": a["aspect_id"], **a["overall"]} for a in _analysis(app_id)["aspects"]
             if a["overall"]["evaluated_count"] >= 10 and a["aspect_id"] not in excluded]
    cands.sort(key=lambda a: (-a["positive_count"] / a["evaluated_count"], -a["evaluated_count"], a["aspect_id"]))
    pick = lambda xs: [(x["aspect_id"], x["positive_count"], x["evaluated_count"]) for x in xs]
    assert pick(game["strengths"]) == pick(cands[:3])


@pytest.mark.parametrize("app_id", READY_GAMES)
def test_representative_reviews_match_sentiment(app_id: int):
    """장점의 대표 리뷰는 그 속성에서 긍정, 주의의 대표 리뷰는 부정으로 라벨된 리뷰여야 한다."""
    items = _load(MOCKS_DIR / "games" / str(app_id) / "reviews.json")
    labels = {(i["review_id"], i["aspect_id"]): i for i in items}
    game = client.get(f"/api/games/{app_id}").json()
    for key, sentiment in (("strengths", "positive"), ("cautions", "negative")):
        for x in game[key]:
            rr = x["representative_review"]
            item = labels[(rr["review_id"], x["aspect_id"])]
            assert item["sentiment"] == sentiment, (key, x["aspect_id"])
            assert rr["evidence"] == item["evidence"] and rr["text"] == item["text"]


# ---------- recommendations ----------

def _recommend(positive: str, negative: str) -> dict:
    res = client.get("/api/recommendations", params={"positive": positive, "negative": negative})
    assert res.status_code == 200, res.text
    return res.json()


def _expected_score(aspects: list[dict]) -> float:
    """v21 3-1 임시 점수식을 테스트 쪽에서 따로 계산한다."""
    pos1, pos2, neg1, neg2 = aspects
    pr = lambda a: 100 * a["positive_count"] / a["evaluated_count"]
    nr = lambda a: 100 * a["negative_count"] / a["evaluated_count"]
    return 0.3 * pr(pos1) + 0.2 * pr(pos2) + 0.3 * (100 - nr(neg1)) + 0.2 * (100 - nr(neg2))


def test_recommendations_candidates_match_game_and_analysis():
    """추천 카드의 기본 정보·집계 = games 응답·analysis overall (v21 5-2: 같은 전체 집계)."""
    for c in _load(MOCKS_DIR / "recommendations.json"):
        game = client.get(f"/api/games/{c['app_id']}").json()
        for key in ("analysis_status", "last_published_at", "name_ko", "name_en", "image_url", "price", "genres", "play_modes"):
            assert c[key] == game[key], (c["app_id"], key)
        if c["analysis_status"] == "ready":
            overall = {a["aspect_id"]: a["overall"] for a in _analysis(c["app_id"])["aspects"]}
            for a in c["aspects"]:
                for key in ("positive_count", "neutral_count", "negative_count", "evaluated_count"):
                    assert a[key] == overall[a["aspect_id"]][key], (c["app_id"], a["aspect_id"], key)
        if c["aspects"] is not None:
            assert [a["aspect_id"] for a in c["aspects"]] == list(ASPECTS)


def test_recommendations_overall_only_counts_match_game_strengths_cautions():
    counts = {a["aspect_id"]: a for a in next(
        c for c in _load(MOCKS_DIR / "recommendations.json") if c["app_id"] == OVERALL_ONLY_GAME)["aspects"]}
    game = client.get(f"/api/games/{OVERALL_ONLY_GAME}").json()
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
    assert NOT_ANALYZED_GAME not in [i["app_id"] for i in items]  # not_analyzed는 추천에서 제외

    selected = positive.split(",") + negative.split(",")
    ranked = [i for i in items if i["rank"] is not None]
    unranked = [i for i in items if i["rank"] is None]
    assert items == ranked + unranked  # 순위 있는 게임이 먼저
    assert [i["rank"] for i in ranked] == list(range(1, len(ranked) + 1))
    assert [i["app_id"] for i in unranked] == sorted(i["app_id"] for i in unranked)
    for i in items:
        assert [a["aspect_id"] for a in i["aspects"]] == selected  # 선택 순서 그대로 4개
        has_zero = any(a["evaluated_count"] == 0 for a in i["aspects"])
        assert (i["score"] is None) == has_zero == (i["rank"] is None)
        if i["score"] is not None:
            assert i["score"] == round(_expected_score(i["aspects"]), 1)
    scores = [(-_expected_score(i["aspects"]), i["app_id"]) for i in ranked]
    assert scores == sorted(scores)  # 점수 내림차순, 동점이면 app_id 순


def test_recommendations_rank_matches_last_published_at_of_game():
    for i in _recommend("art,content", "tech,price")["items"]:
        assert i["last_published_at"] == client.get(f"/api/games/{i['app_id']}").json()["last_published_at"]


@pytest.mark.parametrize("params", [
    {"negative": "tech,price"},                           # positive 없음
    {"positive": "art", "negative": "tech,price"},        # 1개
    {"positive": "art,content,story", "negative": "tech,price"},
    {"positive": "art,fun", "negative": "tech,price"},    # 옛 ID
    {"positive": "art,other", "negative": "tech,price"},  # 15개 밖
    {"positive": "art,art", "negative": "tech,price"},    # 같은 쪽 중복
    {"positive": "art,tech", "negative": "tech,price"},   # 양쪽 선택 (협의 중, BE 제안 422)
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


# ---------- 화면 확인용 가짜 게임이 목적대로 만들어졌는지 ----------
# 아래 판정 함수는 FE가 계산할 규칙(v21 3-2, 3-5)을 테스트용으로 옮긴 것이다. 서버 코드에는 없다.

PATTERN_GAME = 9999003


def _rate(c: dict, key: str) -> float:
    return 100 * c[key] / c["evaluated_count"]


def _pattern(bins: list[dict]) -> str:
    """v21 3-5 평가 패턴 (임시 기준값, 반올림 전 비율)."""
    if any(b["evaluated_count"] < 20 for b in bins):
        return "보류"
    pos = [_rate(b, "positive_count") for b in bins]
    neg = [_rate(b, "negative_count") for b in bins]
    flat = lambda xs: max(xs) - min(xs) <= 15
    if min(pos) >= 75 and flat(pos):
        return "1_all_positive"
    if min(neg) >= 50 and flat(neg):
        return "2_all_negative"
    if any(abs(b - a) >= 20 for xs in (pos, neg) for a, b in zip(xs, xs[1:])):
        return "3_adjacent_gap"
    if min(pos[0], pos[3]) - max(pos[1], pos[2]) >= 15:
        return "4_middle_dip"
    for xs in (pos, neg):
        diffs = [b - a for a, b in zip(xs, xs[1:])]
        if (all(d >= 3 for d in diffs) or all(d <= -3 for d in diffs)) and max(xs) - min(xs) >= 15:
            return "5_trend"
    return "없음"


def test_pattern_game_covers_all_patterns():
    found = {a["aspect_id"]: _pattern(a["bins"]) for a in _analysis(PATTERN_GAME)["aspects"]}
    expected = {"art": "1_all_positive", "tech": "2_all_negative", "content": "3_adjacent_gap",
                "progression": "4_middle_dip", "story": "5_trend", "difficulty": "없음", "sound": "보류"}
    assert {k: found[k] for k in expected} == expected


def _level(c: dict, preferred: bool) -> str:
    """v21 3-2 입문 한줄평 단계 (예시 기준값)."""
    if c["evaluated_count"] == 0:
        return "평가 없음"
    if c["evaluated_count"] < 10:
        return "보류"
    if preferred:
        r = _rate(c, "positive_count")
        return "높음" if r >= 70 else "중간" if r >= 50 else "낮음"
    r = _rate(c, "negative_count")
    return "높음" if r >= 40 else "중간" if r >= 20 else "낮음"


def test_pattern_game_covers_beginner_sentence_levels():
    a = {x["aspect_id"]: x for x in client.get(f"/api/games/{PATTERN_GAME}/beginner-guide").json()["aspects"]}
    preferred = {"control_combat": "높음", "art": "높음", "content": "중간", "story": "낮음"}
    disliked = {"tech": "높음", "ui": "중간", "price": "낮음"}
    others = {"difficulty": "보류", "progression": "보류", "sound": "평가 없음"}
    assert {k: _level(a[k], True) for k in preferred} == preferred
    assert {k: _level(a[k], False) for k in disliked} == disliked
    assert {k: _level(a[k], True) for k in others} == others


@pytest.mark.parametrize("app_id", SYNTHETIC_GAMES)
def test_synthetic_game_has_info_but_no_other_in_counts(app_id: int):
    """기타(i)는 info_count로만, other는 어디에도 집계되지 않는다."""
    body = _analysis(app_id)
    assert sum(a["overall"]["info_count"] for a in body["aspects"]) > 0
    assert "other" not in [a["aspect_id"] for a in body["aspects"]]


def test_recommendations_give_varied_ranks_with_synthetic_games():
    """FE가 순위 목록을 확인할 수 있도록, 흔한 선택에서 순위 있는 게임이 여러 개 나온다."""
    items = _recommend("story,art", "tech,price")["items"]
    assert len([i for i in items if i["rank"] is not None]) >= 4
    # 싱글플레이 게임은 multiplayer 평가가 0건 → 비선호로 고르면 순위 null
    items = _recommend("story,art", "multiplayer,price")["items"]
    assert next(i for i in items if i["app_id"] == PATTERN_GAME)["rank"] is None


# ---------- 리뷰 선정 규칙이 mock에 그대로 적용됐는지 (review_selection) ----------

@pytest.mark.parametrize("app_id", READY_GAMES)
def test_representative_review_is_top_of_review_list(app_id: int):
    """대표 리뷰 = 같은 속성·감성으로 리뷰 목록을 열었을 때 첫 번째 리뷰 (같은 정렬 규칙).

    사람이 고른 리뷰가 아니라 규칙으로 고른 리뷰인지 확인한다.
    """
    game = client.get(f"/api/games/{app_id}").json()
    for key, sentiment in (("strengths", "positive"), ("cautions", "negative")):
        for x in game[key]:
            top = _reviews(app_id, aspect_id=x["aspect_id"], sentiment=sentiment, page_size=1)["items"][0]
            assert x["representative_review"]["review_id"] == top["review_id"], (key, x["aspect_id"])


@pytest.mark.parametrize("app_id", READY_GAMES)
def test_helpful_reviews_have_most_votes(app_id: int):
    """가장 유용한 리뷰의 도움됨 수 ≥ 같은 추천 여부의 어떤 라벨 리뷰보다도 많거나 같다."""
    game = client.get(f"/api/games/{app_id}").json()
    items = _load(MOCKS_DIR / "games" / str(app_id) / "reviews.json")
    for key, up in (("recommended", True), ("not_recommended", False)):
        votes = [i["helpful_votes"] for i in items if i["steam_recommended"] == up]
        picked = game["helpful_reviews"][key]
        if picked is None:
            assert not votes
        else:
            assert picked["helpful_votes"] >= max(votes, default=0), key


@pytest.mark.parametrize("app_id", READY_GAMES)
def test_helpful_reviews_created_at_matches_review_list(app_id: int):
    """명세 3-2 v0.2: 가장 유용한 리뷰의 작성일은 같은 리뷰의 /reviews 작성일과 같다 (라벨이 있는 리뷰일 때)."""
    game = client.get(f"/api/games/{app_id}").json()
    created = {i["review_id"]: i["created_at"] for i in _load(MOCKS_DIR / "games" / str(app_id) / "reviews.json")}
    for key, picked in game["helpful_reviews"].items():
        if picked is not None and picked["review_id"] in created:
            assert picked["created_at"] == created[picked["review_id"]], key
