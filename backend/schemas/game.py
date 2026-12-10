"""GET /api/games/{app_id} 응답 모양 (API 명세 3-2)."""

from datetime import datetime

from pydantic import BaseModel

from backend.schemas.common import AnalysisStatus, AspectCounts, AspectId, BinId, Price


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
    # 이 속성을 평가한 리뷰 전체(긍정·보통·부정)의 플레이타임 중앙값(분). /analysis의 같은 속성 값과 같다
    playtime_median_minutes: int | None
    summary: str
    representative_review: RepresentativeReview | None


class Caution(BaseModel):
    aspect_id: AspectId
    negative_count: int
    evaluated_count: int
    playtime_median_minutes: int | None  # Strength와 같은 기준
    summary: str
    representative_review: RepresentativeReview | None


class HelpfulReview(BaseModel):
    review_id: str
    text: str
    helpful_votes: int
    playtime_at_review_minutes: int
    created_at: datetime  # 작성 시각 (Steam timestamp_created)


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
    korean_supported: bool  # Steam 지원 언어에 한국어가 있으면(인터페이스·자막·음성 중 하나라도) true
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


# ---------- GET /api/games/{app_id}/beginner-guide (명세 3-3) ----------

class BeginnerAspect(AspectCounts):
    aspect_id: AspectId


class BeginnerGuide(BaseModel):
    app_id: int
    analysis_status: AnalysisStatus
    last_published_at: datetime | None
    max_playtime_exclusive: int  # 120분 미만 리뷰만 본다
    # 아래는 데이터 필드. overall_only / not_analyzed면 null
    review_count: int | None  # 120분 미만 범위에서 분석이 끝난 리뷰 수 (aspects가 빈 리뷰 포함)
    aspects: list[BeginnerAspect] | None  # 15개 항상 (0건 포함)
    difficulty_tags: None = None  # v0.8에 난이도 태그가 없어 지금은 항상 null (AI 확인)


# ---------- GET /api/games/{app_id}/analysis (명세 3-5) ----------

class AnalysisBin(BaseModel):
    """플레이타임 구간 하나. 구간 이름(label)은 FE가 경계값으로 만든다."""

    bin_id: BinId
    min_minutes: int  # 포함
    max_minutes_exclusive: int | None  # 미포함. 마지막 구간(b4)은 null
    review_count: int  # 이 구간의 분석 완료 리뷰 수 (aspects가 빈 리뷰 포함)


class AspectBinCounts(AspectCounts):
    bin_id: BinId


class AnalysisAspect(BaseModel):
    aspect_id: AspectId
    # 이 속성을 평가한 리뷰 전체(긍정·보통·부정, info 제외)의 플레이타임 중앙값(분). 평가 0건이면 null
    playtime_median_minutes: int | None
    overall: AspectCounts  # 게임 전체
    bins: list[AspectBinCounts]  # b1~b4 항상 4개


class GameAnalysis(BaseModel):
    app_id: int
    analysis_status: AnalysisStatus
    last_published_at: datetime | None
    # 아래는 데이터 필드. overall_only / not_analyzed면 null
    # 표본 리뷰 전체의 플레이타임 중앙값(분). 구간 b2와 b3의 경계(Q2)와 같다
    playtime_median_minutes: int | None
    bins: list[AnalysisBin] | None  # 항상 4개. 리뷰 수 4등분(사분위)
    aspects: list[AnalysisAspect] | None  # 15개 항상 (0건 포함)
