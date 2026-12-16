"""실데이터 모드(DATA_MODE=real) 검사.

- ai_data/의 게임만 응답하고, 나머지(mock 전용 게임)는 404
- 같은 게임이면 mock 파일과 응답이 같다 (같은 변환 함수) → mock으로 검증한 화면이 실데이터에서도 그대로 나온다
- 집계가 AI 원본 리뷰와 맞는다 (info 제외, 속성 15개, 0건 처리)
- 업데이트 요청은 빈 목록에서 시작해 파일에 저장된다
"""

import json
from collections import Counter

import pytest
from fastapi.testclient import TestClient

from backend import real_data, repository
from backend.config import AI_DATA_DIR, CATALOG_DIR, MOCKS_DIR
from backend.constants import ASPECTS
from backend.main import app

client = TestClient(app)

REAL_APP_IDS = sorted(int(p.name) for p in AI_DATA_DIR.iterdir() if p.is_dir() and p.name.isdigit())
LABEL_TO_SENTIMENT = {"긍정": "positive", "보통": "neutral", "부정": "negative", "기타": "info"}


@pytest.fixture(autouse=True)
def real_mode(monkeypatch, tmp_path):
    monkeypatch.setattr(repository, "DATA_MODE", "real")
    monkeypatch.setattr(repository, "UPDATE_REQUESTS_FILE", tmp_path / "update_requests.json")
    repository.reset_update_requests()
    yield
    repository.reset_update_requests()


def _mock(app_id: int, name: str):
    return json.loads((MOCKS_DIR / "games" / str(app_id) / name).read_text(encoding="utf-8"))


def test_all_ai_data_games_are_loaded():
    """ai_data의 게임은 전부 catalog(상점 정보)와 Steam 공지 파일이 있고, 빠짐없이 읽힌다.

    실패하면 새 게임의 상점 정보를 안 넣은 것: python scripts/fetch_store_info.py → fetch_steam_events.py
    """
    assert REAL_APP_IDS
    assert set(REAL_APP_IDS) <= set(real_data.load_catalog()), "catalog/games.json에 없는 게임"
    missing_events = [i for i in REAL_APP_IDS if not (CATALOG_DIR / "steam_events" / f"{i}.json").exists()]
    assert not missing_events, f"steam_events 없음: {missing_events}"
    assert sorted(real_data.games()) == REAL_APP_IDS


@pytest.mark.parametrize("app_id", REAL_APP_IDS)
@pytest.mark.parametrize("path,mock_file", [("", "game.json"), ("/analysis", "analysis.json"),
                                            ("/situations", "situations.json")])
def test_real_response_matches_mock(app_id, path, mock_file):
    res = client.get(f"/api/games/{app_id}{path}")
    assert res.status_code == 200
    assert res.json() == client.get(f"/api/games/{app_id}{path}").json()  # 캐시가 응답 때문에 바뀌지 않는다
    # mock 모드 응답과 비교 (같은 파일을 FastAPI 응답 모델에 통과시킨 결과)
    repository.DATA_MODE = "mock"
    try:
        assert res.json() == client.get(f"/api/games/{app_id}{path}").json()
    finally:
        repository.DATA_MODE = "real"


@pytest.mark.parametrize("app_id", REAL_APP_IDS)
def test_review_items_match_mock(app_id):
    assert repository.get_review_items(app_id) == _mock(app_id, "reviews.json")


@pytest.mark.parametrize("app_id", [9999001, 9999002, 9999003, 1])  # 578080은 2026-12-14부터 실데이터 있음
def test_games_without_real_data_are_404(app_id):
    for path in ("", "/analysis", "/situations", "/reviews?aspect_id=story"):
        res = client.get(f"/api/games/{app_id}{path}")
        assert res.status_code == 404, path
        assert res.json()["error"]["code"] == "GAME_NOT_FOUND"


@pytest.mark.parametrize("app_id", REAL_APP_IDS)
def test_counts_match_ai_raw_rows(app_id):
    """속성별 긍정·보통·부정 건수 = 원본 리뷰의 라벨 수. info(기타)는 평가 건수에 넣지 않는다."""
    _, rows, _ = real_data.load_ai_files(app_id)
    raw = Counter((a["code"], LABEL_TO_SENTIMENT[a["label"]]) for r in rows for a in r["aspects"])

    analysis = client.get(f"/api/games/{app_id}/analysis").json()
    assert analysis["review_count"] == len(rows)
    assert [a["aspect_id"] for a in analysis["aspects"]] == list(ASPECTS)  # 15개, other 없음
    for aspect in analysis["aspects"]:
        o, code = aspect["overall"], aspect["aspect_id"]
        assert o["positive_count"] == raw[(code, "positive")], code
        assert o["neutral_count"] == raw[(code, "neutral")], code
        assert o["negative_count"] == raw[(code, "negative")], code
        assert o["info_count"] == raw[(code, "info")], code
        assert o["evaluated_count"] == o["positive_count"] + o["neutral_count"] + o["negative_count"]

    # 리뷰 목록 API 전체 건수(info 제외)도 같은 원본에서 나온다
    for code in ASPECTS:
        res = client.get(f"/api/games/{app_id}/reviews", params={"aspect_id": code, "page_size": 1}).json()
        evaluated = sum(raw[(code, s)] for s in ("positive", "neutral", "negative"))
        assert res["total"] == evaluated, code


@pytest.mark.parametrize("app_id", REAL_APP_IDS)
def test_summary_and_tags_pass_through_ai_data(app_id):
    """요약은 AI 문장 그대로(AI가 sample_short로 표시한 속성만 null), 태그는 평가 10건 이상만 (2026-12-13 결정)."""
    ai_game, _, _ = real_data.load_ai_files(app_id)
    ai = {s["code"]: s for s in ai_game["aspect_summaries"]}
    for aspect in client.get(f"/api/games/{app_id}/analysis").json()["aspects"]:
        s, n = ai[aspect["aspect_id"]], aspect["overall"]["evaluated_count"]
        assert aspect["summary"] == (None if s["sample_short"] else s["summary"]), aspect["aspect_id"]
        assert aspect["tags"] == (s["tags"] if n >= 10 else None), aspect["aspect_id"]


def test_recommendations_use_only_real_games():
    res = client.get("/api/recommendations", params={"positive": "story,art", "negative": "tech,price"})
    assert res.status_code == 200
    body = res.json()
    ids = sorted(i["app_id"] for i in body["items"])
    assert ids == REAL_APP_IDS
    for item in body["items"]:
        assert [a["aspect_id"] for a in item["aspects"]] == ["story", "art", "tech", "price"]


def test_admin_game_updates_from_real_files():
    body = client.get("/api/admin/game-updates").json()
    assert body["kpi"] == {"managed_game_count": len(REAL_APP_IDS), "failed_game_count": 0, "open_request_count": 0}
    for item in body["items"]:
        ai_game, _, _ = real_data.load_ai_files(item["app_id"])
        assert item["last_new_review_count"] == ai_game["stats_sample"]["population_count"]
        assert item["last_published_at"] == client.get(f"/api/games/{item['app_id']}").json()["last_published_at"]


def test_update_requests_start_empty_and_persist():
    assert client.get("/api/admin/update-requests").json()["total"] == 0

    res = client.post("/api/games/730/update-requests")
    assert res.status_code == 201
    saved = json.loads(repository.UPDATE_REQUESTS_FILE.read_text(encoding="utf-8"))
    assert [r["request_id"] for r in saved] == [res.json()["request_id"]]

    assert client.post("/api/games/730/update-requests").status_code == 200  # 중복
    assert client.post("/api/games/9999003/update-requests").status_code == 404  # 실데이터 없는 게임 (mock 전용)

    repository.reset_update_requests()  # 서버 재시작과 같은 상황
    page = client.get("/api/admin/update-requests").json()
    assert page["total"] == 1 and page["items"][0]["name_ko"] == "카운터 스트라이크 2"
    assert client.get("/api/admin/game-updates").json()["kpi"]["open_request_count"] == 1


def test_status_change_persists_across_restart():
    from tests.conftest import TEST_LOGIN_ID, TEST_PASSWORD

    request_id = client.post("/api/games/730/update-requests").json()["request_id"]
    token = client.post("/api/admin/login", json={"login_id": TEST_LOGIN_ID, "password": TEST_PASSWORD}).json()["access_token"]
    res = client.patch(f"/api/admin/update-requests/{request_id}", json={"status": "done"},
                       headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 200 and res.json()["name_ko"] == "카운터 스트라이크 2"

    saved = json.loads(repository.UPDATE_REQUESTS_FILE.read_text(encoding="utf-8"))
    assert [r["status"] for r in saved] == ["done"]
    repository.reset_update_requests()  # 서버 재시작과 같은 상황
    assert client.get("/api/admin/update-requests").json()["items"][0]["status"] == "done"
    assert client.get("/api/admin/game-updates").json()["kpi"]["open_request_count"] == 0
