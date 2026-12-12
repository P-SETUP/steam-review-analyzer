"""GET /api/recommendations (명세 3-1)."""

from typing import Annotated

from fastapi import APIRouter, Query

from backend.constants import ASPECTS
from backend.errors import AppError
from backend.schemas.common import ErrorResponse
from backend.schemas.recommendation import Recommendations
from backend.services import recommendations as recommendation_service

router = APIRouter(prefix="/api/recommendations", tags=["recommendations"])


@router.get("", response_model=Recommendations, responses={422: {"model": ErrorResponse, "description": "잘못된 선호도"}})
def get_recommendations(
    positive: Annotated[str, Query(description="선호 속성 2개, 쉼표 구분, 순서 = 순위. 예: story,control_combat")],
    negative: Annotated[str, Query(description="비선호 속성 2개, 쉼표 구분, 순서 = 순위. 예: tech,price")],
):
    """선호도로 계산한 추천 순위. 점수를 낼 수 없는 게임은 rank·score가 null이고 목록 뒤에 온다."""
    pos, neg = _parse(positive, "positive"), _parse(negative, "negative")
    if len(set(pos + neg)) != 4:
        # 같은 속성을 두 번 고르는 경우 (양쪽 선택 포함). 확정: FE가 화면에서 막고 API는 422
        raise AppError(422, "INVALID_PARAMETER", "같은 속성을 두 번 고를 수 없어요.")
    return recommendation_service.recommend(pos, neg)


def _parse(value: str, name: str) -> list[str]:
    ids = [v.strip() for v in value.split(",") if v.strip()]
    if len(ids) != 2:
        raise AppError(422, "INVALID_PARAMETER", f"{name}에는 속성을 2개 골라 주세요.")
    unknown = [v for v in ids if v not in ASPECTS]
    if unknown:
        raise AppError(422, "INVALID_PARAMETER", f"없는 속성이에요: {', '.join(unknown)}")
    return ids
