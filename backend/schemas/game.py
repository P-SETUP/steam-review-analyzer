"""GET /api/games/{app_id}, /analysis, /situations 응답 모양 (API 명세 3-2, 3-3, 3-5, v0.3)."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel

from backend.schemas.common import AnalysisStatus, AspectCounts, AspectId, BinId, EvidenceSpan, Price, Sentiment


class Requirements(BaseModel):
    minimum: str
    recommended: str | None


class RepresentativeReview(BaseModel):
    review_id: str  # 숫자가 아니라 문자열 (명세 1-2)
    text: str
    evidence: list[EvidenceSpan]
    playtime_at_review_minutes: int | None  # 작성 당시 플레이타임이 없으면 null
    helpful_votes: int


class Strength(BaseModel):
    aspect_id: AspectId
    positive_count: int
    evaluated_count: int
    # 이 속성을 평가한 리뷰 전체(긍정·보통·부정)의 플레이타임 중앙값(분). /analysis의 같은 속성 값과 같다
    playtime_median_minutes: int | None
    summary: str  # AI 속성 요약 (/analysis의 같은 속성 summary). 장점·주의 기준(최소 10건) 이상만 뽑히므로 항상 있다 (요약은 3건부터)
    representative_review: RepresentativeReview | None


class Caution(BaseModel):
    aspect_id: AspectId
    negative_count: int
    evaluated_count: int
    playtime_median_minutes: int | None  # Strength와 같은 기준
    summary: str
    representative_review: RepresentativeReview | None


class StatsSample(BaseModel):
    """통계 표본 정보. 화면 문구 "최근 {years_used}년 리뷰 {population_count}건 중 {review_count}건 기준"."""

    review_count: int
    population_count: int
    years_used: int
    oldest_review_at: datetime
    newest_review_at: datetime
    collected_at: datetime


class SteamScoreItem(BaseModel):
    positive_count: int
    negative_count: int
    total_count: int
    label: str  # Steam 평가 문구 원문 (예: "Very Positive")


class SteamScore(BaseModel):
    """Steam 전체 리뷰의 추천 수 (리뷰 폭탄 기간 포함). 추천율 = positive_count ÷ total_count (FE 계산)."""

    korean: SteamScoreItem
    all: SteamScoreItem


ReferenceUpdateHiddenReason = Literal["no_major_update", "before_sample_period", "too_few_after"]


class ReferenceUpdate(BaseModel):
    """리뷰의 '업데이트 이전·이후' 표시 기준 (명세 3-2). display가 false면 이전·이후 표시와 구분선, '업데이트 이후' 묶음을 숨긴다."""

    date: datetime | None  # 가장 최근 '주요 업데이트' 공지 날짜. 주요 업데이트가 없을 때만 null (숨기는 경우에도 준다)
    title: str | None  # 그 공지 제목
    before_count: int | None  # 통계 표본에서 date보다 앞에 쓴 리뷰 수
    after_count: int | None  # date와 같거나 뒤에 쓴 리뷰 수
    display: bool
    hidden_reason: ReferenceUpdateHiddenReason | None  # display가 true면 null


class GameDetail(BaseModel):
    app_id: int
    analysis_status: AnalysisStatus
    last_published_at: datetime | None  # 분석 결과가 없으면 null

    # 게임 기본 정보 (백엔드가 Steam 상점에서 가져옴)
    name_ko: str
    name_en: str
    image_url: str
    genres: list[str]
    play_modes: list[str]
    price: Price | None  # 상점에 가격이 없으면 null (예: 판매 중단된 EA SPORTS FC 25)
    korean_supported: bool  # Steam 지원 언어에 한국어가 있으면(인터페이스·자막·음성 중 하나라도) true
    gamepad_support: bool
    requirements: Requirements

    # 분석 결과. not_analyzed면 null (명세 1-7)
    headline: str | None
    description: str | None
    stats_sample: StatsSample | None
    reference_update: ReferenceUpdate | None  # not_analyzed면 null
    steam_score: SteamScore | None
    strengths: list[Strength] | None
    cautions: list[Caution] | None


# ---------- GET /api/games/{app_id}/analysis (명세 3-3) ----------

class AnalysisBin(BaseModel):
    """플레이타임 구간 하나. 구간 이름(label)은 FE가 경계값으로 만든다."""

    bin_id: BinId
    min_minutes: int  # 포함
    max_minutes_exclusive: int | None  # 미포함. 마지막 구간(b3)은 null
    review_count: int  # 이 구간의 표본 리뷰 수 (aspects가 빈 리뷰 포함)


class AspectBinCounts(AspectCounts):
    bin_id: BinId


class AspectTags(BaseModel):
    positive: list[str]  # 0~2개, '#' 포함
    negative: list[str]


class AnalysisAspect(BaseModel):
    aspect_id: AspectId
    # 이 속성을 평가한 리뷰 전체(긍정·보통·부정, info 제외)의 플레이타임 중앙값(분). 평가 0건이면 null
    playtime_median_minutes: int | None
    overall: AspectCounts  # 게임 전체
    bins: list[AspectBinCounts]  # b1~b3 항상 3개
    summary: str | None  # AI 요약 한 문장. 평가 3건 미만이면 null (AI가 sample_short로 표시)
    tags: AspectTags | None  # 평가 10건 미만이면 null (요약이 null이어도 null)


class GameAnalysis(BaseModel):
    app_id: int
    analysis_status: AnalysisStatus
    last_published_at: datetime | None
    # 아래는 데이터 필드. overall_only / not_analyzed면 null
    review_count: int | None  # 통계 표본 리뷰 수
    playtime_median_minutes: int | None  # 표본 전체의 작성 당시 플레이타임 중앙값(분)
    bins: list[AnalysisBin] | None  # 항상 3개. 리뷰 수 3등분
    aspects: list[AnalysisAspect] | None  # 15개 항상 (0건 포함)


# ---------- GET /api/games/{app_id}/situations (명세 3-5) ----------

SituationId = Literal["beginner", "top_playtime", "refunded", "after_update"]


class SituationAspect(BaseModel):
    aspect_id: AspectId
    sentiment: Sentiment  # info가 올 수 있다
    evidence: list[EvidenceSpan]


class SituationReview(BaseModel):
    review_id: str
    text: str
    steam_recommended: bool
    playtime_at_review_minutes: int | None
    created_at: datetime
    helpful_votes: int
    refunded: bool
    situations: list[SituationId]  # 이 리뷰가 속한 묶음 전부
    aspects: list[SituationAspect]  # 하이라이트용. 라벨이 없으면 []


class TopAspect(BaseModel):
    aspect_id: AspectId
    review_count: int  # 묶음 리뷰 중 이 속성을 평가(긍정·보통·부정)한 리뷰 수


class SituationGroup(BaseModel):
    situation_id: SituationId
    review_count: int
    # 리뷰를 뽑은 기간: 최근 1년에서 무작위로 뽑고, 모자라면 1년씩 넓힌다 (통계 표본과 같은 규칙). 1이면 최근 1년
    years_used: int
    is_short: bool  # 끝까지 넓혀도 30건이 안 됐으면 true
    threshold_minutes: int | None  # top_playtime만. 상위 1% 기준 시간(분)
    top_aspects: list[TopAspect]  # 최대 3개
    reviews: list[SituationReview]  # 최신순


class GameSituations(BaseModel):
    app_id: int
    analysis_status: AnalysisStatus
    last_published_at: datetime | None
    # beginner, top_playtime, refunded 순서로 항상 3개. 기준 업데이트를 보여 줄 때(reference_update.display)만 4번째 after_update가 붙는다. ready가 아니면 null
    groups: list[SituationGroup] | None
