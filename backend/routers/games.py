"""/api/games/{app_id} 아래의 API. URL과 파라미터만 다루고, 데이터는 repository에서 가져온다."""

from fastapi import APIRouter

from backend import repository
from backend.schemas.common import ErrorResponse
from backend.schemas.game import Complaints, GameDetail

router = APIRouter(prefix="/api/games", tags=["games"])


@router.get(
    "/{app_id}",
    response_model=GameDetail,
    responses={404: {"model": ErrorResponse, "description": "없는 게임"}},
)
def get_game(app_id: int):
    """게임 상세 (명세 3-2)."""
    return repository.get_game(app_id)


@router.get(
    "/{app_id}/complaints",
    response_model=Complaints,
    responses={404: {"model": ErrorResponse, "description": "없는 게임"}},
)
def get_complaints(app_id: int):
    """주요 불만 TOP 5 (명세 3-4)."""
    return repository.get_complaints(app_id)
