"""/api/games/{app_id} 아래의 API. URL과 파라미터만 다루고, 데이터는 repository에서 가져온다."""

from typing import Annotated, Literal

from fastapi import APIRouter, Query

from backend import repository
from backend.errors import AppError
from backend.schemas.common import AspectId, ErrorResponse, Sentiment
from backend.schemas.game import BeginnerGuide, Complaints, GameAnalysis, GameDetail
from backend.schemas.review import ReviewPage
from backend.services import reviews as review_service

router = APIRouter(prefix="/api/games", tags=["games"])

# 404·422 응답 모양을 /docs에 보여 주기 위한 공통 설명
ERRORS = {
    404: {"model": ErrorResponse, "description": "없는 게임"},
    422: {"model": ErrorResponse, "description": "잘못된 요청 값"},
}
BIN_IDS = {"b1", "b2", "b3", "b4"}
BEGINNER_MAX_PLAYTIME = 120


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


@router.get("/{app_id}/beginner-guide", response_model=BeginnerGuide, responses=ERRORS)
def get_beginner_guide(app_id: int):
    """입문 가이드: 플레이타임 120분 미만 리뷰 집계 (명세 3-3)."""
    return repository.get_beginner_guide(app_id)


@router.get("/{app_id}/analysis", response_model=GameAnalysis, responses=ERRORS)
def get_analysis(app_id: int):
    """플레이타임 4구간별 속성 건수 (명세 3-5). 평가 패턴은 FE가 계산한다."""
    return repository.get_analysis(app_id)


@router.get("/{app_id}/reviews", response_model=ReviewPage, responses=ERRORS)
def get_reviews(
    app_id: int,
    aspect_id: Annotated[AspectId, Query(description="속성 15개 중 하나")],
    sentiment: Annotated[Sentiment | None, Query(description="생략하면 positive·neutral·negative 전체")] = None,
    bin_ids: Annotated[str | None, Query(description="쉼표 구분, 예: b1,b3")] = None,
    max_playtime_exclusive: Annotated[int | None, Query(description="입문 범위 조회용. 120만 허용")] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=50)] = 3,
    sort: Annotated[Literal["helpful", "latest"], Query(description="helpful: 도움됨순(기본) / latest: 최신순")] = "helpful",
):
    """속성별 리뷰 목록 (명세 3-6). 항목 1개 = 리뷰 1개 × 속성 1개."""
    bin_list = None
    if bin_ids is not None:
        bin_list = [b.strip() for b in bin_ids.split(",") if b.strip()]
        if not bin_list or not set(bin_list) <= BIN_IDS:
            raise AppError(422, "INVALID_PARAMETER", "bin_ids는 b1~b4를 쉼표로 구분해 주세요.")
    if max_playtime_exclusive is not None and max_playtime_exclusive != BEGINNER_MAX_PLAYTIME:
        raise AppError(422, "INVALID_PARAMETER", "max_playtime_exclusive는 120만 쓸 수 있어요.")
    if bin_list is not None and max_playtime_exclusive is not None:
        raise AppError(422, "INVALID_PARAMETER", "bin_ids와 max_playtime_exclusive는 같이 쓸 수 없어요.")

    return review_service.search_reviews(
        app_id, aspect_id, sentiment, bin_list, max_playtime_exclusive, page, page_size, sort
    )
