import type { AspectId } from '../constants/aspects'
import type { BeginnerGuide, BinId, Complaints, GameAnalysis, GameDetail, Recommendations, ReviewPage, Sentiment, UpdateRequestCreated } from './types'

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

/** 입문 구간(리뷰 작성 당시 120분 미만)의 속성별 집계 */
export async function fetchBeginnerGuide(appId: number, signal?: AbortSignal): Promise<BeginnerGuide> {
  return (await request<BeginnerGuide>('GET', `/api/games/${appId}/beginner-guide`, signal)).data
}

/** 전체 플레이타임 기준 부정률 상위 속성 */
export async function fetchComplaints(appId: number, signal?: AbortSignal): Promise<Complaints> {
  return (await request<Complaints>('GET', `/api/games/${appId}/complaints`, signal)).data
}

/** 플레이타임 구간 4개와 속성별 전체·구간별 감성 건수. 상세 분석의 두 화면이 같이 쓴다 */
export async function fetchAnalysis(appId: number, signal?: AbortSignal): Promise<GameAnalysis> {
  return (await request<GameAnalysis>('GET', `/api/games/${appId}/analysis`, signal)).data
}

/**
 * 리뷰 조회 조건. 백엔드 라우터(routers/games.py)가 실제로 받는 것만 둔다.
 * 정렬은 helpful 하나뿐이라 보내지 않고, 명세의 topic_id는 아직 라우터에 없어 넣지 않았다.
 */
export interface ReviewQuery {
  aspectId: AspectId
  sentiment?: Sentiment
  binIds?: BinId[]
  maxPlaytimeExclusive?: 120
  page?: number
  pageSize?: number
}

export async function fetchReviews(appId: number, query: ReviewQuery, signal?: AbortSignal): Promise<ReviewPage> {
  const params = new URLSearchParams({ aspect_id: query.aspectId })
  if (query.sentiment) params.set('sentiment', query.sentiment)
  if (query.binIds && query.binIds.length > 0) params.set('bin_ids', query.binIds.join(','))
  if (query.maxPlaytimeExclusive !== undefined) params.set('max_playtime_exclusive', String(query.maxPlaytimeExclusive))
  if (query.page !== undefined) params.set('page', String(query.page))
  if (query.pageSize !== undefined) params.set('page_size', String(query.pageSize))
  return (await request<ReviewPage>('GET', `/api/games/${appId}/reviews?${params}`, signal)).data
}

/** 201이면 새로 접수, 200이면 이미 미완료 요청이 있는 것이다(is_duplicate). 요청 본문은 없다. */
export async function postUpdateRequest(appId: number): Promise<UpdateRequestCreated> {
  return (await request<UpdateRequestCreated>('POST', `/api/games/${appId}/update-requests`)).data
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
