// 백엔드 backend/schemas/game.py, schemas/common.py의 GET /api/games/{app_id} 응답 모양.

import type { AspectId } from '../constants/aspects'

export type AnalysisStatus = 'ready' | 'overall_only' | 'not_analyzed'

export interface Price {
  is_free: boolean
  amount: number
  currency: 'KRW'
}

export interface Requirements {
  minimum: string
  recommended: string | null
}

export interface RepresentativeReview {
  review_id: string
  text: string
  evidence: string[]
  playtime_at_review_minutes: number
  helpful_votes: number
}

export interface Strength {
  aspect_id: AspectId
  positive_count: number
  evaluated_count: number
  summary: string
  representative_review: RepresentativeReview | null
}

export interface Caution {
  aspect_id: AspectId
  negative_count: number
  evaluated_count: number
  summary: string
  representative_review: RepresentativeReview | null
}

export interface HelpfulReview {
  review_id: string
  text: string
  helpful_votes: number
  playtime_at_review_minutes: number
}

export interface GameDetail {
  app_id: number
  analysis_status: AnalysisStatus
  last_published_at: string | null
  name_ko: string
  name_en: string
  image_url: string
  genres: string[]
  play_modes: string[]
  price: Price
  korean_supported: boolean
  gamepad_support: boolean
  requirements: Requirements
  // 아래는 분석 결과. not_analyzed면 null
  headline: string | null
  description: string | null
  strengths: Strength[] | null
  cautions: Caution[] | null
  helpful_reviews: {
    recommended: HelpfulReview | null
    not_recommended: HelpfulReview | null
  } | null
}

// ---------- GET /api/games/{app_id}/reviews (backend/schemas/review.py) ----------

export type Sentiment = 'positive' | 'neutral' | 'negative'
export type BinId = 'b1' | 'b2' | 'b3' | 'b4'

/** 항목 1개 = 리뷰 1개 × 속성 1개 */
export interface ReviewItem {
  review_id: string
  aspect_id: AspectId
  sentiment: Sentiment
  topic_id: null // 세부 요인은 P1이라 지금은 항상 null
  bin_id: BinId | null
  text: string // Steam 마크업과 줄바꿈이 원문 그대로
  evidence: string[]
  playtime_at_review_minutes: number
  created_at: string
  helpful_votes: number
  steam_recommended: boolean
}

export interface ReviewPage {
  total: number
  page: number
  page_size: number
  analysis_status: AnalysisStatus
  last_published_at: string | null
  items: ReviewItem[]
}

// ---------- POST /api/games/{app_id}/update-requests (backend/schemas/admin.py) ----------

export type RequestStatus = 'pending' | 'progress' | 'done'

export interface UpdateRequestCreated {
  request_id: string | null // 중복 요청이면 null
  app_id: number
  status: RequestStatus
  requested_at: string
  is_duplicate: boolean
}

// ---------- GET /api/recommendations (backend/schemas/recommendation.py) ----------

export interface RecommendationAspect {
  aspect_id: AspectId
  positive_count: number
  neutral_count: number
  negative_count: number
  evaluated_count: number
}

export interface RecommendationItem {
  app_id: number
  analysis_status: AnalysisStatus
  last_published_at: string | null
  name_ko: string
  name_en: string
  image_url: string
  price: Price
  genres: string[]
  play_modes: string[]
  /** 점수 높은 순 순위. 점수를 낼 수 없으면 null */
  rank: number | null
  /** 0~100, 소수 첫째 자리. 서버가 계산한 값을 그대로 쓴다 */
  score: number | null
  /** 선택한 4개: 선호1, 선호2, 비선호1, 비선호2 순서 */
  aspects: RecommendationAspect[]
}

export interface Recommendations {
  total: number
  /** 순위 있는 게임 먼저(순위 순), 그다음 순위 없는 게임 */
  items: RecommendationItem[]
}

// ---------- GET /api/games/{app_id}/beginner-guide (backend/schemas/game.py, 명세 3-3) ----------

export interface BeginnerAspect {
  aspect_id: AspectId
  positive_count: number
  neutral_count: number
  negative_count: number
  evaluated_count: number
  info_count: number
}

export interface BeginnerGuide {
  app_id: number
  analysis_status: AnalysisStatus
  last_published_at: string | null
  /** 리뷰 작성 당시 플레이타임 상한(분, 미포함). 지금은 120 */
  max_playtime_exclusive: number
  // 아래는 데이터 필드. overall_only·not_analyzed면 null
  review_count: number | null
  /** 15개를 항상 보낸다(0건 포함) */
  aspects: BeginnerAspect[] | null
  difficulty_tags: null // v0.8에 난이도 체감 태그가 없어 지금은 항상 null (AI 확인)
}

// ---------- GET /api/games/{app_id}/complaints (backend/schemas/game.py, 명세 3-4) ----------

export interface ComplaintItem {
  /** 부정률 순 순위. 서버가 정한 값을 그대로 쓴다 */
  rank: number
  aspect_id: AspectId
  negative_count: number
  evaluated_count: number
  topics: null // 세부 불만 요인은 P1이라 지금은 항상 null
}

export interface Complaints {
  app_id: number
  analysis_status: AnalysisStatus
  last_published_at: string | null
  /** 부정률 순 최대 5개(최소 평가 건수 미만 제외). overall_only·not_analyzed면 null, []는 조건에 맞는 속성 없음 */
  top: ComplaintItem[] | null
}

// ---------- GET /api/games/{app_id}/analysis (backend/schemas/game.py, 명세 3-5) ----------

export interface AspectCounts {
  positive_count: number
  neutral_count: number
  negative_count: number
  evaluated_count: number
  info_count: number
}

/** 플레이타임 구간 하나. 경계는 서버가 정한다. 구간 이름은 FE가 경계값으로 만든다 */
export interface AnalysisBin {
  bin_id: BinId
  min_minutes: number // 포함
  max_minutes_exclusive: number | null // 미포함. 마지막 구간은 null
  review_count: number
}

export interface AspectBinCounts extends AspectCounts {
  bin_id: BinId
}

export interface AnalysisAspect {
  aspect_id: AspectId
  overall: AspectCounts
  bins: AspectBinCounts[]
}

export interface GameAnalysis {
  app_id: number
  analysis_status: AnalysisStatus
  last_published_at: string | null
  // 아래는 데이터 필드. overall_only·not_analyzed면 null
  bins: AnalysisBin[] | null
  aspects: AnalysisAspect[] | null
}
