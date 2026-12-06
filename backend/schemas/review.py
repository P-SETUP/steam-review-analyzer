"""GET /api/games/{app_id}/reviews 응답 모양 (API 명세 3-6)."""

from datetime import datetime

from pydantic import BaseModel

from backend.schemas.common import AnalysisStatus, AspectId, BinId, Sentiment


class ReviewItem(BaseModel):
    """항목 1개 = 리뷰 1개 × 속성 1개."""

    review_id: str
    aspect_id: AspectId
    sentiment: Sentiment
    topic_id: None = None  # P1
    bin_id: BinId | None  # 플레이타임 결측이면 null일 수 있음 (협의 중)
    text: str  # Steam 마크업과 줄바꿈이 원문 그대로
    evidence: list[str]
    playtime_at_review_minutes: int
    created_at: datetime
    helpful_votes: int
    steam_recommended: bool


class ReviewPage(BaseModel):
    total: int  # 조건에 맞는 전체 건수 (페이지와 무관)
    page: int
    page_size: int
    analysis_status: AnalysisStatus
    last_published_at: datetime | None
    items: list[ReviewItem]  # 결과가 없으면 []
