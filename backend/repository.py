"""데이터를 어디서 읽을지 정하는 곳.

DATA_MODE가 "mock"이면 mocks/ 폴더의 JSON을 그대로 돌려준다.
"real"(실데이터 계산)은 아직 없다. 나중에 이 파일 안에서만 채운다.
"""

import json
from pathlib import Path

from backend.config import DATA_MODE, MOCKS_DIR
from backend.errors import AppError


def get_game(app_id: int) -> dict:
    return _read_game_mock(app_id, "game.json")


def get_complaints(app_id: int) -> dict:
    return _read_game_mock(app_id, "complaints.json")


def _read_game_mock(app_id: int, filename: str) -> dict:
    """mocks/games/{app_id}/{filename}을 읽는다. 게임 폴더가 없으면 404."""
    _ensure_mock_mode()
    game_dir = MOCKS_DIR / "games" / str(app_id)
    if not game_dir.is_dir():
        raise AppError(404, "GAME_NOT_FOUND", "게임을 찾을 수 없어요.")
    return _read_json(game_dir / filename)


def _ensure_mock_mode() -> None:
    if DATA_MODE != "mock":
        raise AppError(500, "INTERNAL_ERROR", "실데이터 모드는 아직 준비 중이에요.")


def _read_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))
