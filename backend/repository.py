"""데이터를 어디서 읽을지 정하는 곳. 라우터·서비스는 모드를 모른다.

DATA_MODE가 "mock"이면 mocks/ 폴더의 JSON을 그대로 돌려준다.
"real"이면 ai_data/의 AI 원본 파일로 만든 응답을 돌려준다 (backend/real_data.py). 응답 모양은 두 모드가 같다.
"""

import json
from pathlib import Path

from backend import real_data
from backend.config import DATA_MODE, MOCKS_DIR, UPDATE_REQUESTS_FILE
from backend.errors import AppError


def get_game(app_id: int) -> dict:
    return _game_part(app_id, "game")


def get_analysis(app_id: int) -> dict:
    return _game_part(app_id, "analysis")


def get_situations(app_id: int) -> dict:
    return _game_part(app_id, "situations")


def get_review_items(app_id: int) -> list[dict]:
    """검색 대상 리뷰 항목 전체 (리뷰 1개 × 속성 1개). 필터·정렬·페이지는 services/reviews.py가 한다."""
    return _game_part(app_id, "reviews")


def get_recommendation_candidates() -> list[dict]:
    """추천 후보 게임 전체 (기본 정보 + 속성 15개 전체 집계). 점수·순위는 services/recommendations.py가 한다."""
    if DATA_MODE == "real":
        return real_data.recommendation_candidates()
    return _read_json(MOCKS_DIR / "recommendations.json")


def get_game_update_records() -> list[dict]:
    """관리 대상 게임별 수집·분석 실행 기록."""
    if DATA_MODE == "real":
        return real_data.game_update_records()
    return _read_json(MOCKS_DIR / "admin" / "game-updates.json")


# ---------- 업데이트 요청 (POST로 바뀌는 유일한 데이터) ----------
#
# mock 모드: mocks/admin/update-requests.json을 처음 한 번 메모리에 올리고, POST로 만든 요청을 거기에 더한다.
#   파일에는 쓰지 않으므로 서버를 다시 켜면 처음 상태로 돌아간다.
# real 모드: 가짜 요청 없이 빈 목록에서 시작하고, 받은 요청을 UPDATE_REQUESTS_FILE에 저장해 재시작해도 남긴다.

_update_requests: list[dict] | None = None


def list_update_requests() -> list[dict]:
    global _update_requests
    if _update_requests is None:
        if DATA_MODE == "real":
            path = UPDATE_REQUESTS_FILE
            _update_requests = _read_json(path) if path.exists() else []
        else:
            _update_requests = _read_json(MOCKS_DIR / "admin" / "update-requests.json")
    return _update_requests


def add_update_request(request: dict) -> None:
    list_update_requests().append(request)
    _save_update_requests()


def update_request_status(request_id: str, status: str) -> None:
    """요청 한 건의 상태를 바꾼다. 있는 요청인지는 서비스가 먼저 확인한다."""
    for request in list_update_requests():
        if request["request_id"] == request_id:
            request["status"] = status
    _save_update_requests()


def _save_update_requests() -> None:
    """real 모드만 파일에 쓴다. mock 모드는 메모리에만 두므로 재시작하면 처음 상태로 돌아간다."""
    if DATA_MODE == "real":
        UPDATE_REQUESTS_FILE.parent.mkdir(parents=True, exist_ok=True)
        UPDATE_REQUESTS_FILE.write_text(
            json.dumps(list_update_requests(), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def reset_update_requests() -> None:
    """메모리의 요청 목록을 버리고 다음 조회 때 파일에서 다시 읽게 한다 (테스트용)."""
    global _update_requests
    _update_requests = None


def _game_part(app_id: int, part: str):
    """게임 한 개의 game / analysis / situations / reviews. 없는 게임이면 404."""
    if DATA_MODE == "real":
        out = real_data.games().get(app_id)
        if out is None:
            raise _not_found()
        return out[part]

    game_dir = MOCKS_DIR / "games" / str(app_id)
    if not game_dir.is_dir():
        raise _not_found()
    return _read_json(game_dir / f"{part}.json")


def _not_found() -> AppError:
    return AppError(404, "GAME_NOT_FOUND", "게임을 찾을 수 없어요.")


def _read_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))
