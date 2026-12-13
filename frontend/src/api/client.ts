import type { AspectId } from '../constants/aspects'
import type {
  BinId,
  GameAnalysis,
  GameDetail,
  GameUpdates,
  Recommendations,
  RequestStatus,
  ReviewPage,
  ReviewSentiment,
  RunResult,
  Situations,
  UpdateRequestCreated,
  UpdateRequestPage,
} from './types'

const BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000'

/** 서버가 오류 응답을 준 경우. status가 0이면 서버에 닿지 못한 것이다. */
export class ApiError extends Error {
  readonly status: number
  readonly code: string | null

  constructor(status: number, code: string | null, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

async function request<T>(method: 'GET' | 'POST', path: string, signal?: AbortSignal): Promise<{ status: number; data: T }> {
  let response: Response
  try {
    response = await fetch(`${BASE_URL}${path}`, { method, signal })
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === 'AbortError') throw cause
    throw new ApiError(0, null, '서버에 연결하지 못했어요.')
  }
  if (!response.ok) {
    // 명세 1-9 형식 { error: { code, message } }. 그 밖의 형식(FastAPI 기본 detail)은 코드 없이 다룬다.
    const body: unknown = await response.json().catch(() => null)
    const error = (body as { error?: { code?: unknown; message?: unknown } } | null)?.error
    const code = typeof error?.code === 'string' ? error.code : null
    const message = typeof error?.message === 'string' ? error.message : `요청에 실패했어요. (HTTP ${response.status})`
    throw new ApiError(response.status, code, message)
  }
  return { status: response.status, data: (await response.json()) as T }
}

export async function fetchGame(appId: number, signal?: AbortSignal): Promise<GameDetail> {
  return (await request<GameDetail>('GET', `/api/games/${appId}`, signal)).data
}

/** 플레이타임 구간 3개와 속성 15개의 전체·구간별 건수, 요약, 해시태그 (명세 3-3) */
export async function fetchAnalysis(appId: number, signal?: AbortSignal): Promise<GameAnalysis> {
  return (await request<GameAnalysis>('GET', `/api/games/${appId}/analysis`, signal)).data
}

/** 상황별 리뷰 묶음 3개 (명세 3-5) */
export async function fetchSituations(appId: number, signal?: AbortSignal): Promise<Situations> {
  return (await request<Situations>('GET', `/api/games/${appId}/situations`, signal)).data
}

/** 리뷰 조회 조건 (명세 3-4) */
export interface ReviewQuery {
  aspectId: AspectId
  /** 생략하면 긍정·보통·부정 전체(기타 제외) */
  sentiment?: ReviewSentiment
  /** true: 게임을 추천한 리뷰만, false: 비추천만 */
  recommended?: boolean
  binIds?: BinId[]
  page?: number
  /** 기본 3, 최대 100 */
  pageSize?: number
  sort?: 'helpful' | 'latest'
}

export async function fetchReviews(appId: number, query: ReviewQuery, signal?: AbortSignal): Promise<ReviewPage> {
  const params = new URLSearchParams({ aspect_id: query.aspectId })
  if (query.sentiment) params.set('sentiment', query.sentiment)
  if (query.recommended !== undefined) params.set('recommended', String(query.recommended))
  if (query.binIds && query.binIds.length > 0) params.set('bin_ids', query.binIds.join(','))
  if (query.page !== undefined) params.set('page', String(query.page))
  if (query.pageSize !== undefined) params.set('page_size', String(query.pageSize))
  if (query.sort) params.set('sort', query.sort)
  return (await request<ReviewPage>('GET', `/api/games/${appId}/reviews?${params}`, signal)).data
}

/** 201이면 새로 접수, 200이면 이미 미완료 요청이 있는 것이다(is_duplicate). 요청 본문은 없다. */
export async function postUpdateRequest(appId: number): Promise<UpdateRequestCreated> {
  return (await request<UpdateRequestCreated>('POST', `/api/games/${appId}/update-requests`)).data
}

/** 관리자 게임별 현황의 검색·필터(v0.1 3-8, 팀 Mock routers/admin.py). 빈 검색어는 보내지 않는다 */
export interface GameUpdatesQuery {
  q?: string
  result?: RunResult
}

/** 게임별 수집·분석 현황과 KPI. KPI는 검색·필터와 관계없이 전체 기준이다. 개발 단계라 인증 없이 부른다(협의 중) */
export async function fetchGameUpdates(query: GameUpdatesQuery, signal?: AbortSignal): Promise<GameUpdates> {
  const params = new URLSearchParams()
  const q = query.q?.trim()
  if (q) params.set('q', q)
  if (query.result) params.set('result', query.result)
  const text = params.toString()
  return (await request<GameUpdates>('GET', `/api/admin/game-updates${text ? `?${text}` : ''}`, signal)).data
}

/** 관리자 요청 목록의 검색·필터·쪽 */
export interface UpdateRequestsQuery {
  q?: string
  status?: RequestStatus
  page: number
  /** 서버 기본 10, 최대 50 */
  pageSize: number
}

/** 사용자 업데이트 요청 목록. 서버가 최신 요청부터 준다 */
export async function fetchUpdateRequests(query: UpdateRequestsQuery, signal?: AbortSignal): Promise<UpdateRequestPage> {
  const params = new URLSearchParams()
  const q = query.q?.trim()
  if (q) params.set('q', q)
  if (query.status) params.set('status', query.status)
  params.set('page', String(query.page))
  params.set('page_size', String(query.pageSize))
  return (await request<UpdateRequestPage>('GET', `/api/admin/update-requests?${params}`, signal)).data
}

/** 선호 2개·비선호 2개(순서 = 순위)로 추천 목록을 받는다. 점수와 순위는 서버가 계산한다. */
export async function fetchRecommendations(
  positive: readonly [AspectId, AspectId],
  negative: readonly [AspectId, AspectId],
  signal?: AbortSignal,
): Promise<Recommendations> {
  const params = new URLSearchParams({ positive: positive.join(','), negative: negative.join(',') })
  return (await request<Recommendations>('GET', `/api/recommendations?${params}`, signal)).data
}
