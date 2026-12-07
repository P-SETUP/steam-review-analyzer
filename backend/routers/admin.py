"""관리자 API (명세 3-8). 개발 단계에서는 인증 없이 열어 둔다 (공개 배포 전에 권한 검사 추가, 협의)."""

from typing import Annotated

from fastapi import APIRouter, Query

from backend.schemas.admin import GameUpdates, RequestStatus, RunResult, UpdateRequestPage
from backend.services import admin as admin_service

router = APIRouter(prefix="/api/admin", tags=["admin"])


@router.get("/game-updates", response_model=GameUpdates)
def get_game_updates(
    q: Annotated[str | None, Query(description="게임 이름(한·영) 일부 또는 app_id")] = None,
    result: Annotated[RunResult | None, Query(description="마지막 실행 결과")] = None,
):
    """게임별 수집·분석 현황. kpi는 검색·필터와 관계없이 전체 기준이다."""
    return admin_service.game_updates(q, result)


@router.get("/update-requests", response_model=UpdateRequestPage)
def get_update_requests(
    q: Annotated[str | None, Query(description="게임 이름(한·영) 일부 또는 app_id")] = None,
    status: Annotated[RequestStatus | None, Query()] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=50)] = 10,
):
    """사용자 업데이트 요청 목록. 최신 요청 먼저."""
    return admin_service.list_update_requests(q, status, page, page_size)
