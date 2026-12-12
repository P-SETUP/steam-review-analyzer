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


# 감성 값 (명세 1-4). info(기타)는 평가 건수에서 빠지고 info_count로 따로 센다
Sentiment = Literal["positive", "neutral", "negative", "info"]

# 플레이타임 구간 ID (명세 3-3). 항상 3개 (리뷰 수 3등분)
BinId = Literal["b1", "b2", "b3"]


class EvidenceSpan(BaseModel):
    """근거 구절 (명세 1-10). review.text.slice(start, end) == text. 원문에서 못 찾으면 start·end가 null."""

    text: str
    start: int | None  # JS 문자열 인덱스(UTF-16 코드 단위)
    end: int | None  # 미포함


class SentimentCounts(BaseModel):
    """속성 하나의 감성별 건수 (명세 1-5). recommendations가 쓴다."""

    positive_count: int
    neutral_count: int
    negative_count: int
    evaluated_count: int  # positive + neutral + negative


class AspectCounts(SentimentCounts):
    """감성별 건수 + info 건수. analysis가 쓴다."""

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
