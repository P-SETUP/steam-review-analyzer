"""mock JSON이 명세(schemas)와 맞는지, API가 명세대로 응답하는지 검사한다.

실행: 저장소 최상위에서 `pytest`
"""

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.config import MOCKS_DIR
from backend.main import app
from backend.schemas.game import Complaints, GameDetail

client = TestClient(app)

# mock 파일 종류 → 검사할 응답 모델. 새 API의 schema를 만들면 여기에 한 줄씩 추가한다.
MOCK_SCHEMAS = {
    "games/*/game.json": GameDetail,
    "games/*/complaints.json": Complaints,
}

# game.json과 상태를 맞춰야 하는 게임별 mock 파일. 새 API를 만들면 여기에 추가한다.
GAME_SUB_MOCKS = ["complaints.json"]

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
    model.model_validate(_load(path))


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


@pytest.mark.parametrize("url", ["/api/games/12345", "/api/games/12345/complaints"])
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
