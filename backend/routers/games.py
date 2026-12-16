"""/api/games/{app_id} 아래의 API. URL과 파라미터만 다루고, 데이터는 repository에서 가져온다."""

from typing import Annotated, Literal

from fastapi import APIRouter, Query

from backend import repository
from backend.errors import AppError
from backend.pipeline.stats import BIN_IDS
from backend.schemas.common import AspectId, ErrorResponse, Sentiment
from backend.schemas.game import GameAnalysis, GameDetail, GameSituations
from backend.schemas.review import ReviewPage
from backend.services import reviews as review_service

router = APIRouter(prefix="/api/games", tags=["games"])

# 404·422 응답 모양을 /docs에 보여 주기 위한 공통 설명
ERRORS = {
    404: {"model": ErrorResponse, "description": "없는 게임"},
    422: {"model": ErrorResponse, "description": "잘못된 요청 값"},
}


@router.get(
    "/{app_id}",
    response_model=GameDetail,
    responses={404: {"model": ErrorResponse, "description": "없는 게임"}},
)
def get_game(app_id: int):
    """게임 상세 (명세 3-2)."""
    return repository.get_game(app_id)


@router.get("/{app_id}/analysis", response_model=GameAnalysis, responses=ERRORS)
def get_analysis(app_id: int):
    """플레이타임 3구간별 속성 건수 + 속성 요약·해시태그 (명세 3-3). 비율·판정은 FE가 계산한다."""
    return repository.get_analysis(app_id)


@router.get("/{app_id}/situations", response_model=GameSituations, responses=ERRORS)
def get_situations(app_id: int):
    """상황별 리뷰 묶음 3개: 입문자, 플레이타임 상위 1%, 환불 (명세 3-5)."""
    return repository.get_situations(app_id)


@router.get("/{app_id}/reviews", response_model=ReviewPage, responses=ERRORS)
def get_reviews(
    app_id: int,
    aspect_id: Annotated[AspectId, Query(description="속성 15개 중 하나")],
    sentiment: Annotated[Sentiment | None, Query(description="생략하면 positive·neutral·negative 전체 (info 제외)")] = None,
    recommended: Annotated[bool | None, Query(description="true: 게임 추천 리뷰만, false: 비추천만")] = None,
    bin_ids: Annotated[str | None, Query(description="쉼표 구분, 예: b1,b3")] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 3,
    sort: Annotated[Literal["helpful", "latest"], Query(description="helpful: 도움됨순(기본) / latest: 최신순")] = "helpful",
):
    """속성별 리뷰 목록 (명세 3-4). 항목 1개 = 리뷰 1개 × 속성 1개."""
    bin_list = None
    if bin_ids is not None:
        bin_list = [b.strip() for b in bin_ids.split(",") if b.strip()]
        if not bin_list or not set(bin_list) <= set(BIN_IDS):
            raise AppError(422, "INVALID_PARAMETER", "bin_ids는 b1~b3을 쉼표로 구분해 주세요.")

    return review_service.search_reviews(app_id, aspect_id, sentiment, recommended, bin_list, page, page_size, sort)
