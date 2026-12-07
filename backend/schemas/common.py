"""여러 API가 같이 쓰는 응답 모양 (API 명세 1장)."""

from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel

from backend.constants import ASPECTS


def _check_aspect_id(value: str) -> str:
    if value not in ASPECTS:
        raise ValueError(f"없는 aspect_id: {value}")
    return value


# 속성 15개 중 하나만 허용 (other 제외). 목록은 constants.ASPECTS
AspectId = Annotated[str, AfterValidator(_check_aspect_id)]

# 분석 진행 상태 (명세 1-7)
AnalysisStatus = Literal["ready", "overall_only", "not_analyzed"]


# 리뷰 목록에서 고를 수 있는 감성 (info는 목록에 나오지 않음, 명세 3-6)
Sentiment = Literal["positive", "neutral", "negative"]

# 플레이타임 구간 ID (명세 3-5). 항상 4개
BinId = Literal["b1", "b2", "b3", "b4"]


class SentimentCounts(BaseModel):
    """속성 하나의 감성별 건수 (명세 1-5). recommendations가 쓴다."""

    positive_count: int
    neutral_count: int
    negative_count: int
    evaluated_count: int  # positive + neutral + negative


class AspectCounts(SentimentCounts):
    """감성별 건수 + info 건수. beginner-guide, analysis가 같이 쓴다."""

    info_count: int  # 분모에서 제외, 따로 센다


class Price(BaseModel):
    is_free: bool
    amount: int  # 원 단위. 무료면 0
    currency: Literal["KRW"]


# 오류 응답 (명세 1-9): { "error": { "code": ..., "message": ... } }
class ErrorBody(BaseModel):
    code: str
    message: str


class ErrorResponse(BaseModel):
    error: ErrorBody
