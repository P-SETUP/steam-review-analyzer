"""관리자 API (명세 3-8, docs/admin-api-spec.md).

- 로그인(POST /login)은 인증 없이 부른다.
- 상태 변경(PATCH)은 항상 로그인이 필요하다.
- 조회(GET 2개)는 ADMIN_READ_REQUIRES_AUTH(기본 true)가 켜져 있을 때만 로그인이 필요하다.
"""

from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Query

from backend import auth
from backend.constants import KST
from backend.schemas.admin import (
    AdminLoginRequest,
    AdminLoginResponse,
    GameUpdates,
    RequestStatus,
    RunResult,
    UpdateRequestItem,
    UpdateRequestPage,
    UpdateRequestStatusChange,
)
from backend.schemas.common import ErrorResponse
from backend.services import admin as admin_service

router = APIRouter(prefix="/api/admin", tags=["admin"])

UNAUTHORIZED = {401: {"model": ErrorResponse, "description": "로그인 필요 (토큰 없음·만료)"}}


@router.post(
    "/login",
    response_model=AdminLoginResponse,
    responses={401: {"model": ErrorResponse, "description": "아이디 또는 비밀번호가 틀림"}},
)
def login(body: AdminLoginRequest):
    """관리자 로그인. 받은 access_token을 이후 관리자 API의 Authorization: Bearer 헤더에 넣는다."""
    return auth.login(body.login_id, body.password, datetime.now(KST))


@router.get(
    "/game-updates",
    response_model=GameUpdates,
    responses=UNAUTHORIZED,
    dependencies=[Depends(auth.require_admin_read)],
)
def get_game_updates(
    q: Annotated[str | None, Query(description="게임 이름(한·영) 일부 또는 app_id")] = None,
    result: Annotated[RunResult | None, Query(description="마지막 실행 결과")] = None,
):
    """게임별 수집·분석 현황. kpi는 검색·필터와 관계없이 전체 기준이다."""
    return admin_service.game_updates(q, result)


@router.get(
    "/update-requests",
    response_model=UpdateRequestPage,
    responses=UNAUTHORIZED,
    dependencies=[Depends(auth.require_admin_read)],
)
def get_update_requests(
    q: Annotated[str | None, Query(description="게임 이름(한·영) 일부 또는 app_id")] = None,
    status: Annotated[RequestStatus | None, Query()] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=50)] = 10,
):
    """사용자 업데이트 요청 목록. 최신 요청 먼저."""
    return admin_service.list_update_requests(q, status, page, page_size)


@router.patch(
    "/update-requests/{request_id}",
    response_model=UpdateRequestItem,
    responses={
        **UNAUTHORIZED,
        404: {"model": ErrorResponse, "description": "없는 요청"},
        409: {"model": ErrorResponse, "description": "같은 게임에 다른 미처리 요청이 있음"},
    },
    dependencies=[Depends(auth.require_admin)],
)
def change_update_request_status(request_id: str, body: UpdateRequestStatusChange):
    """요청 처리 상태 변경. 어느 방향으로든 바꿀 수 있다. 바꿔도 수집·분석은 실행되지 않는다."""
    return admin_service.change_update_request_status(request_id, body.status)
