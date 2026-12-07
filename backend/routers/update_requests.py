"""POST /api/games/{app_id}/update-requests (명세 3-7)."""

from datetime import datetime

from fastapi import APIRouter, Response

from backend.constants import KST
from backend.schemas.admin import UpdateRequestCreated
from backend.schemas.common import ErrorResponse
from backend.services import admin as admin_service

router = APIRouter(tags=["update-requests"])


@router.post(
    "/api/games/{app_id}/update-requests",
    response_model=UpdateRequestCreated,
    status_code=201,
    responses={
        200: {"model": UpdateRequestCreated, "description": "이미 미완료 요청이 있음 (is_duplicate: true, request_id: null)"},
        404: {"model": ErrorResponse, "description": "없는 게임"},
    },
)
def create_update_request(app_id: int, response: Response):
    """게임 데이터 업데이트 요청. 요청 본문은 없다. 요청을 받아도 수집·분석이 자동으로 실행되지는 않는다."""
    body, created = admin_service.create_update_request(app_id, datetime.now(KST))
    if not created:
        response.status_code = 200
    return body
