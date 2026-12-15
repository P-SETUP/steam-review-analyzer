"""관리자 API와 업데이트 요청 응답 모양 (API 명세 3-7, 3-8)."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel

# 요청 처리 상태: 접수 / 처리 중 / 완료. pending·progress가 "미처리"
RequestStatus = Literal["pending", "progress", "done"]
OPEN_REQUEST_STATUSES = ("pending", "progress")

# 수집·분석 실행 결과
RunResult = Literal["success", "failed"]


# ---------- POST /api/games/{app_id}/update-requests (명세 3-7) ----------

class UpdateRequestCreated(BaseModel):
    request_id: str | None  # 중복 요청이면 null (다른 사람의 요청 ID를 노출하지 않음)
    app_id: int
    status: RequestStatus
    requested_at: datetime
    is_duplicate: bool


# ---------- GET /api/admin/update-requests (명세 3-8) ----------

class UpdateRequest(BaseModel):
    """요청 한 건. mocks/admin/update-requests.json도 이 모양의 목록이다 (name_ko 제외)."""

    request_id: str
    app_id: int
    requested_at: datetime
    requester_type: Literal["anonymous"]  # 사용자 로그인이 없어서 지금은 이 값 하나
    status: RequestStatus


class UpdateRequestItem(UpdateRequest):
    name_ko: str


class UpdateRequestPage(BaseModel):
    total: int
    page: int
    page_size: int
    items: list[UpdateRequestItem]


# ---------- GET /api/admin/game-updates (명세 3-8) ----------

class RunRecord(BaseModel):
    run_at: datetime  # 실행 시작 시각
    result: RunResult
    new_review_count: int  # 실패면 0
    error_summary: str | None  # 성공이면 null


class GameUpdateRecord(BaseModel):
    """mocks/admin/game-updates.json의 항목 하나 = 게임별 실행 기록.

    이름·반영 시각은 game.json에서, 미처리 요청 수는 요청 목록에서 가져와 응답을 만든다.
    """

    app_id: int
    last_collected_at: datetime | None  # 마지막으로 수집에 "성공"한 시각. 한 번도 성공 못 했으면 null
    last_new_review_count: int  # 마지막 성공 실행의 신규 리뷰 수. 성공한 적 없으면 0
    last_run_result: RunResult | None  # 마지막 실행 결과. 실행한 적 없으면 null
    recent_runs: list[RunRecord]  # 최근 3건, 최신순


class GameUpdateItem(GameUpdateRecord):
    name_ko: str
    last_published_at: datetime | None  # 실행이 실패해도 이전 반영 시각을 유지
    open_request_count: int


class AdminKpi(BaseModel):
    """검색·필터와 관계없이 관리 대상 전체 기준."""

    managed_game_count: int
    failed_game_count: int  # 마지막 실행이 실패인 게임 수
    open_request_count: int  # pending + progress 요청 수


class GameUpdates(BaseModel):
    kpi: AdminKpi
    items: list[GameUpdateItem]


# ---------- POST /api/admin/login (docs/admin-api-spec.md 2절) ----------

class AdminLoginRequest(BaseModel):
    login_id: str
    password: str


class AdminLoginResponse(BaseModel):
    access_token: str  # 이후 관리자 API 헤더에 Authorization: Bearer <access_token>
    token_type: Literal["bearer"]
    expires_at: datetime  # 8시간 뒤 (KST)


# ---------- PATCH /api/admin/update-requests/{request_id} (3절) ----------

class UpdateRequestStatusChange(BaseModel):
    status: RequestStatus
