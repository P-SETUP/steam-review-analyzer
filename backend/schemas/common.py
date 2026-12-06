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
