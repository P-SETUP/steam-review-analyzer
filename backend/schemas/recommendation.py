"""GET /api/recommendations 응답 모양 (API 명세 3-1)."""

from datetime import datetime

from pydantic import BaseModel

from backend.schemas.common import AnalysisStatus, AspectId, Price, SentimentCounts


class RecommendationAspect(SentimentCounts):
    """선택한 속성 하나의 게임 전체 집계."""

    aspect_id: AspectId


class GameSummary(BaseModel):
    """추천 목록 카드에 쓰는 게임 기본 정보. 값은 games/{app_id}와 같다."""

    app_id: int
    analysis_status: AnalysisStatus
    last_published_at: datetime | None
    name_ko: str
    name_en: str
    image_url: str
    price: Price | None  # 상점에 가격이 없으면 null (예: 판매 중단된 EA SPORTS FC 25)
    genres: list[str]
    play_modes: list[str]


class RecommendationCandidate(GameSummary):
    """mocks/recommendations.json의 항목 하나 = 추천 후보 게임 + 속성 15개 전체 집계.

    응답 한 개가 아니라 "계산 재료"다. 점수·순위·선택 속성 고르기는 services/recommendations.py가 한다.
    """

    aspects: list[RecommendationAspect] | None  # 15개. not_analyzed면 null


class RecommendationItem(GameSummary):
    rank: int | None  # 점수를 낼 수 없거나 분석 전 게임이면 null (명세 3-1)
    score: float | None  # 0~100, 소수 첫째 자리
    aspects: list[RecommendationAspect] | None  # 선택한 4개: 선호1, 선호2, 비선호1, 비선호2 순서. 분석 전 게임은 null


class Recommendations(BaseModel):
    total: int
    items: list[RecommendationItem]  # 순위 있는 게임 먼저(순위 순), 그다음 순위 없는 게임(app_id 순)
