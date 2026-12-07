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


def get_beginner_guide(app_id: int) -> dict:
    return _read_game_mock(app_id, "beginner-guide.json")


def get_analysis(app_id: int) -> dict:
    return _read_game_mock(app_id, "analysis.json")


def get_review_items(app_id: int) -> list[dict]:
    """검색 대상 리뷰 항목 전체 (리뷰 1개 × 속성 1개). 필터·정렬·페이지는 services/reviews.py가 한다."""
    return _read_game_mock(app_id, "reviews.json")


def get_recommendation_candidates() -> list[dict]:
    """추천 후보 게임 전체 (기본 정보 + 속성 15개 전체 집계). 점수·순위는 services/recommendations.py가 한다."""
    _ensure_mock_mode()
    return _read_json(MOCKS_DIR / "recommendations.json")


def get_game_update_records() -> list[dict]:
    """관리 대상 게임별 수집·분석 실행 기록."""
    _ensure_mock_mode()
    return _read_json(MOCKS_DIR / "admin" / "game-updates.json")


# ---------- 업데이트 요청 (mock에서도 POST로 바뀌어야 하는 유일한 데이터) ----------
#
# mock 모드에서는 mocks/admin/update-requests.json을 처음 한 번 메모리에 올리고, POST로 만든 요청을 거기에 더한다.
# 파일에는 쓰지 않으므로 서버를 다시 켜면(--reload로 파일이 바뀌어 재시작될 때 포함) 처음 상태로 돌아간다.
# 실데이터 모드에서는 이 부분이 DB 읽기·쓰기로 바뀐다.

_update_requests: list[dict] | None = None


def list_update_requests() -> list[dict]:
    global _update_requests
    _ensure_mock_mode()
    if _update_requests is None:
        _update_requests = _read_json(MOCKS_DIR / "admin" / "update-requests.json")
    return _update_requests


def add_update_request(request: dict) -> None:
    list_update_requests().append(request)


def reset_update_requests() -> None:
    """메모리의 요청 목록을 버리고 다음 조회 때 파일에서 다시 읽게 한다 (테스트용)."""
    global _update_requests
    _update_requests = None


def _read_game_mock(app_id: int, filename: str):
    """mocks/games/{app_id}/{filename}을 읽는다. 게임 폴더가 없으면 404."""
    _ensure_mock_mode()
    game_dir = MOCKS_DIR / "games" / str(app_id)
    if not game_dir.is_dir():
        raise AppError(404, "GAME_NOT_FOUND", "게임을 찾을 수 없어요.")
    return _read_json(game_dir / filename)


def _ensure_mock_mode() -> None:
    if DATA_MODE != "mock":
        raise AppError(500, "INTERNAL_ERROR", "실데이터 모드는 아직 준비 중이에요.")


def _read_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))
