"""GET /api/games/{app_id} 응답 모양 (API 명세 3-2)."""

from datetime import datetime

from pydantic import BaseModel

from backend.schemas.common import AnalysisStatus, AspectId, Price


class Requirements(BaseModel):
    minimum: str
    recommended: str | None


class RepresentativeReview(BaseModel):
    review_id: str  # 숫자가 아니라 문자열 (명세 1-2)
    text: str
    evidence: list[str]
    playtime_at_review_minutes: int
    helpful_votes: int


class Strength(BaseModel):
    aspect_id: AspectId
    positive_count: int
    evaluated_count: int
    summary: str
    representative_review: RepresentativeReview | None


class Caution(BaseModel):
    aspect_id: AspectId
    negative_count: int
    evaluated_count: int
    summary: str
    representative_review: RepresentativeReview | None


class HelpfulReview(BaseModel):
    review_id: str
    text: str
    helpful_votes: int
    playtime_at_review_minutes: int


class HelpfulReviews(BaseModel):
    recommended: HelpfulReview | None
    not_recommended: HelpfulReview | None


class GameDetail(BaseModel):
    app_id: int
    analysis_status: AnalysisStatus
    last_published_at: datetime | None  # 분석 결과가 없으면 null

    # 게임 기본 정보
    name_ko: str
    name_en: str
    image_url: str
    genres: list[str]
    play_modes: list[str]
    price: Price
    korean_supported: bool
    gamepad_support: bool
    requirements: Requirements

    # 분석 결과. not_analyzed면 null (명세 1-7)
    headline: str | None
    description: str | None
    strengths: list[Strength] | None
    cautions: list[Caution] | None
    helpful_reviews: HelpfulReviews | None


# ---------- GET /api/games/{app_id}/complaints (명세 3-4) ----------

class ComplaintItem(BaseModel):
    rank: int
    aspect_id: AspectId
    negative_count: int
    evaluated_count: int
    topics: None = None  # 세부 불만 요인은 P1이라 지금은 항상 null


class Complaints(BaseModel):
    app_id: int
    analysis_status: AnalysisStatus
    last_published_at: datetime | None
    # 부정률 TOP 최대 5개. overall_only / not_analyzed면 null ([]는 "불만 속성 없음")
    top: list[ComplaintItem] | None
