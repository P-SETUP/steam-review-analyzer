// API 명세 v0.3(팀 저장소 docs/api-spec.md)의 응답 모양.
// 2026-12-13에 백엔드 Mock v0.3의 실제 응답과 스키마(backend/schemas)에 대조해 맞췄다. 절 번호는 이 명세의 번호다.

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

/** 근거 구절(명세 1-10). 위치는 Steam 마크업을 지우기 전 원문의 JS 문자열 인덱스이고 end는 미포함이다. 못 찾았으면 둘 다 null */
export interface Evidence {
  text: string
  start: number | null
  end: number | null
}

export interface RepresentativeReview {
  review_id: string
  text: string
  evidence: Evidence[]
  playtime_at_review_minutes: number | null
  helpful_votes: number
}

export interface Strength {
  aspect_id: AspectId
  positive_count: number
  evaluated_count: number
  playtime_median_minutes: number | null
  summary: string | null
  representative_review: RepresentativeReview | null
}

export interface Caution {
  aspect_id: AspectId
  negative_count: number
  evaluated_count: number
  playtime_median_minutes: number | null
  summary: string | null
  representative_review: RepresentativeReview | null
}

/** 통계 표본 정보(명세 3-2) */
export interface StatsSample {
  review_count: number
  population_count: number
  years_used: number
  oldest_review_at: string
  newest_review_at: string
  collected_at: string
}

/** Steam 전체 리뷰의 추천 수 한 묶음(명세 3-2). 추천율은 FE가 positive_count ÷ total_count로 계산한다 */
export interface SteamScoreItem {
  positive_count: number
  negative_count: number
  total_count: number
  /** Steam 평가 문구 원문(예: "Very Positive") */
  label: string
}

/** Steam 추천 수(명세 3-2). 리뷰 폭탄 기간을 포함한 Steam 전체 리뷰 기준이라 통계 표본의 비율과 섞지 않는다 */
export interface SteamScore {
  /** 한국어 리뷰 */
  korean: SteamScoreItem
  /** 전체 언어 */
  all: SteamScoreItem
}

export type ReferenceUpdateHiddenReason = 'no_major_update' | 'before_sample_period' | 'too_few_after'

/**
 * 리뷰의 '업데이트 이전·이후' 표시 기준(명세 3-2). display가 false면 이전·이후 표시와 '업데이트 이후' 묶음을 보이지 않는다.
 * 주요 업데이트가 없으면(no_major_update) date·title·건수가 모두 null이다. 숨기는 다른 경우에는 값이 온다.
 */
export interface ReferenceUpdate {
  /** 가장 최근 '주요 업데이트' 공지 날짜 */
  date: string | null
  title: string | null
  /** 통계 표본에서 date보다 앞에 쓴 리뷰 수 */
  before_count: number | null
  /** date와 같거나 뒤에 쓴 리뷰 수 */
  after_count: number | null
  display: boolean
  /** display가 true면 null */
  hidden_reason: ReferenceUpdateHiddenReason | null
}

// ---------- GET /api/games/{app_id} (명세 3-2) ----------

export interface GameDetail {
  app_id: number
  analysis_status: AnalysisStatus
  last_published_at: string | null
  name_ko: string
  name_en: string
  image_url: string
  genres: string[]
  play_modes: string[]
  price: Price | null
  korean_supported: boolean
  gamepad_support: boolean
  requirements: Requirements
  // 아래는 분석 결과. not_analyzed면 null
  headline: string | null
  description: string | null
  stats_sample: StatsSample | null
  /** 업데이트 이전·이후 표시의 기준. 화면 표시는 아직 만들지 않았다(보이는 최소 건수가 협의 중, 정해야할것 98번) */
  reference_update: ReferenceUpdate | null
  /** Steam 추천 수. 게임 요약 위쪽에 한국어 리뷰 기준 추천율로 보인다(2026-12-13 FE 담당자 요청, lib/steamScore). 한국어·전체 중 어느 기준인지는 팀 미정이라 임시다(정해야할것 82번) */
  steam_score: SteamScore | null
  strengths: Strength[] | null
  cautions: Caution[] | null
}

// ---------- GET /api/games/{app_id}/reviews (명세 3-4) ----------

/** 평가 건수에 들어가는 감성 */
export type Sentiment = 'positive' | 'neutral' | 'negative'
/** 리뷰 항목에 올 수 있는 값. info는 sentiment=info로 요청했을 때만 온다 */
export type ReviewSentiment = Sentiment | 'info'
export type BinId = 'b1' | 'b2' | 'b3'

/** 항목 1개 = 리뷰 1개 × 속성 1개 */
export interface ReviewItem {
  review_id: string
  aspect_id: AspectId
  sentiment: ReviewSentiment
  bin_id: BinId | null
  text: string // Steam 마크업과 줄바꿈이 원문 그대로
  evidence: Evidence[]
  playtime_at_review_minutes: number | null
  created_at: string
  helpful_votes: number
  steam_recommended: boolean
}

export interface ReviewCounts {
  /** sentiment 조건만 빼고 센 감성별 건수 */
  sentiment: { positive: number; neutral: number; negative: number; info: number }
  /** recommended 조건만 빼고 센 추천·비추천 건수 */
  recommended: { recommended: number; not_recommended: number }
}

export interface ReviewPage {
  total: number
  page: number
  page_size: number
  analysis_status: AnalysisStatus
  last_published_at: string | null
  counts: ReviewCounts
  items: ReviewItem[]
}

// ---------- GET /api/games/{app_id}/situations (명세 3-5) ----------

/** after_update는 기준 업데이트를 보일 때(reference_update.display)만 4번째 묶음으로 온다 */
export type SituationId = 'beginner' | 'top_playtime' | 'refunded' | 'after_update'

export interface SituationLabel {
  aspect_id: AspectId
  sentiment: ReviewSentiment
  evidence: Evidence[]
}

export interface SituationReview {
  review_id: string
  text: string
  steam_recommended: boolean
  playtime_at_review_minutes: number | null
  created_at: string
  helpful_votes: number
  refunded: boolean
  /** 이 리뷰가 속한 묶음 전부 */
  situations: SituationId[]
  aspects: SituationLabel[]
}

export interface SituationGroup {
  situation_id: SituationId
  review_count: number
  /** 리뷰를 뽑은 기간(년). 최근 1년에서 뽑고 모자라면 1년씩 넓힌다. 1이면 최근 1년 */
  years_used: number
  /** 끝까지 넓혀도 30건이 안 됐으면 true */
  is_short: boolean
  /** top_playtime 묶음의 기준 시간(분). 다른 묶음은 null */
  threshold_minutes: number | null
  top_aspects: { aspect_id: AspectId; review_count: number }[]
  reviews: SituationReview[]
}

export interface Situations {
  app_id: number
  analysis_status: AnalysisStatus
  last_published_at: string | null
  /** beginner, top_playtime, refunded 순서로 3개. 기준 업데이트를 보일 때만 4번째 after_update가 붙는다. overall_only·not_analyzed면 null */
  groups: SituationGroup[] | null
}

// ---------- POST /api/games/{app_id}/update-requests (명세 3-6) ----------

export type RequestStatus = 'pending' | 'progress' | 'done'

export interface UpdateRequestCreated {
  request_id: string | null // 중복 요청이면 null
  app_id: number
  status: RequestStatus
  requested_at: string
  is_duplicate: boolean
}

// ---------- 관리자 GET /api/admin/game-updates, GET /api/admin/update-requests ----------
// 명세 v0.3 3-7은 "v0.2와 같다"고만 적는다(v0.2 문서는 FE에 없음). 모양은 v0.1 3-8과 팀 Mock(backend/schemas/admin.py)으로 확인했다.

/** 수집·분석 실행 결과 */
export type RunResult = 'success' | 'failed'

export interface RunRecord {
  run_at: string // 실행 시작 시각
  result: RunResult
  new_review_count: number // 실패면 0
  error_summary: string | null // 성공이면 null
}

export interface GameUpdateItem {
  app_id: number
  name_ko: string
  last_collected_at: string | null // 마지막으로 수집에 성공한 시각. 성공한 적 없으면 null
  last_published_at: string | null // 실행이 실패해도 이전 반영 시각을 유지
  last_new_review_count: number // 마지막 성공 실행의 신규 리뷰 수. 성공한 적 없으면 0
  last_run_result: RunResult | null // 실행한 적 없으면 null
  open_request_count: number
  recent_runs: RunRecord[] // 최신순 최대 3건
}

/** 검색·필터와 관계없이 관리 대상 전체 기준 */
export interface AdminKpi {
  managed_game_count: number
  failed_game_count: number // 마지막 실행이 실패인 게임 수
  open_request_count: number // pending + progress
}

export interface GameUpdates {
  kpi: AdminKpi
  items: GameUpdateItem[]
}

export interface UpdateRequestItem {
  request_id: string
  app_id: number
  name_ko: string
  requested_at: string
  requester_type: string // 사용자 로그인이 없어 지금은 'anonymous' 하나
  status: RequestStatus
}

export interface UpdateRequestPage {
  total: number
  page: number
  page_size: number
  items: UpdateRequestItem[]
}

// ---------- POST /api/admin/login (experiments/admin-api-spec.md 2절, 2026-12-15 백엔드 제안) ----------
// PATCH /api/admin/update-requests/{request_id}의 응답은 UpdateRequestItem과 같은 모양이다(같은 문서 3절)

export interface AdminLoginResponse {
  access_token: string
  token_type: string // 'bearer'
  expires_at: string // ISO 8601. 8시간 만료는 제안 단계
}

// ---------- GET /api/recommendations (명세 3-1) ----------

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
  price: Price | null
  genres: string[]
  play_modes: string[]
  /** 점수 높은 순 순위. 점수를 낼 수 없으면 null */
  rank: number | null
  /** 0~100, 소수 첫째 자리. 서버가 계산한 값을 그대로 쓴다 */
  score: number | null
  /** 선택한 4개: 선호1, 선호2, 비선호1, 비선호2 순서. 분석 전 게임은 null */
  aspects: RecommendationAspect[] | null
}

export interface Recommendations {
  total: number
  /** 순위 있는 게임 먼저(순위 순), 그다음 순위 없는 게임 */
  items: RecommendationItem[]
}

// ---------- GET /api/games/{app_id}/analysis (명세 3-3) ----------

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

export interface AspectTags {
  positive: string[]
  negative: string[]
}

export interface AnalysisAspect {
  aspect_id: AspectId
  /** 그 속성을 평가한 리뷰의 작성 당시 플레이타임 중앙값. 평가 0건이면 null */
  playtime_median_minutes: number | null
  overall: AspectCounts
  bins: AspectBinCounts[]
  /** AI 요약 한 문장. 평가 3건 미만이면 null(명세 v0.3.1, 2026-12-13 변경. 이전 30건) */
  summary: string | null
  /** 해시태그. 표시용으로만 쓴다. 평가 10건 미만이면 null(명세 v0.3.1, 2026-12-13 변경. 이전 30건) */
  tags: AspectTags | null
}

export interface GameAnalysis {
  app_id: number
  analysis_status: AnalysisStatus
  last_published_at: string | null
  // 아래는 데이터 필드. overall_only·not_analyzed면 null
  review_count: number | null
  playtime_median_minutes: number | null
  bins: AnalysisBin[] | null
  aspects: AnalysisAspect[] | null
}
