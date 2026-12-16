"""GET /api/games/{app_id}/reviews 응답 모양 (API 명세 3-4, v0.3)."""

from datetime import datetime

from pydantic import BaseModel

from backend.schemas.common import AnalysisStatus, AspectId, BinId, EvidenceSpan, Sentiment


class ReviewItem(BaseModel):
    """항목 1개 = 리뷰 1개 × 속성 라벨 1개."""

    review_id: str
    aspect_id: AspectId
    sentiment: Sentiment  # info는 sentiment=info로 요청했을 때만 나온다
    bin_id: BinId | None  # 작성 당시 플레이타임이 없으면 null
    text: str  # Steam 마크업과 줄바꿈이 원문 그대로
    evidence: list[EvidenceSpan]
    playtime_at_review_minutes: int | None
    created_at: datetime
    helpful_votes: int
    steam_recommended: bool


class SentimentFilterCounts(BaseModel):
    positive: int
    neutral: int
    negative: int
    info: int


class RecommendedFilterCounts(BaseModel):
    recommended: int
    not_recommended: int


class ReviewCounts(BaseModel):
    """필터 칩 옆 숫자. 각 항목은 자기 필터만 빼고 나머지 조건을 적용한 건수다."""

    sentiment: SentimentFilterCounts
    recommended: RecommendedFilterCounts


class ReviewPage(BaseModel):
    total: int  # 조건에 맞는 전체 건수 (페이지와 무관)
    page: int
    page_size: int
    analysis_status: AnalysisStatus
    last_published_at: datetime | None
    counts: ReviewCounts
    items: list[ReviewItem]  # 결과가 없으면 []
