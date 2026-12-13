// 리뷰 목록의 상태(계산 층): 더 보기로 이어 붙이기, 늦게 온 응답 버리기, 더 보기의 끝. 화면과 요청은 모른다(설계서 4-7절).
// 전체 건수(total), 칩 숫자(counts), 순서는 서버 값을 그대로 가진다. 받은 목록에서 다시 세거나 다시 정렬하지 않는다(4-6절 ④).

import type { AspectCounts, ReviewCounts, ReviewItem, ReviewPage } from '../api/types'
import { TENTATIVE } from '../constants/thresholds'
import { countsProblem } from './aspectStats'

export type ReviewListState =
  | { key: string; status: 'loading' }
  | { key: string; status: 'error'; message: string; retryable: boolean }
  | {
      key: string
      status: 'ready'
      items: ReviewItem[]
      /** 조건에 맞는 전체 건수(서버 값) */
      total: number
      /** 칩 옆 숫자(서버 값) */
      counts: ReviewCounts
      /** 마지막으로 받은 페이지 */
      page: number
      pageSize: number
      /** 더 받을 것이 없음: 받은 페이지 × 페이지 크기가 전체 건수 이상이거나 빈 페이지가 왔다. 붙인 개수로 판단하지 않는다 */
      ended: boolean
      more: 'idle' | 'loading' | 'error'
      moreMessage: string | null
      /** 1페이지를 받았을 때의 반영 시각. 더 보기 응답과 다르면 그 사이에 데이터가 바뀐 것이다 */
      publishedAt: string | null
    }

export type ReviewListAction =
  | { type: 'loaded'; key: string; page: number; pageSize: number; data: ReviewPage }
  | { type: 'failed'; key: string; page: number; message: string; retryable: boolean }
  | { type: 'more'; key: string }
  /** 더 보기 요청이 취소됨(목록을 닫았거나 조건이 바뀜). 기다림을 풀지 않으면 다시 열었을 때 더 보기가 멈춘 채 남는다 */
  | { type: 'moreCancelled'; key: string }

export const loadingState = (key: string): ReviewListState => ({ key, status: 'loading' })

/** 같은 항목인지: 리뷰 번호 + 요소 + 감성 (항목 1개 = 리뷰 1개 × 요소 라벨 1개, 명세 3-4절) */
export const itemKey = (item: ReviewItem) => `${item.review_id}|${item.aspect_id}|${item.sentiment}`

/** 지금 조건(key)의 상태만 화면에 낸다. 다른 조건의 상태가 남아 있으면 불러오는 중으로 본다 */
export function currentState(state: ReviewListState, key: string): ReviewListState {
  return state.key === key ? state : loadingState(key)
}

/** 더 보기를 누를 수 있는지. 불러오는 중이거나 끝이면 false. 더 보기가 실패한 뒤에는 다시 누를 수 있다 */
export function canLoadMore(state: ReviewListState): boolean {
  return state.status === 'ready' && state.more !== 'loading' && !state.ended
}

const isEnd = (page: number, pageSize: number, data: ReviewPage) => page * pageSize >= data.total || data.items.length === 0

export function reviewListReducer(state: ReviewListState, action: ReviewListAction): ReviewListState {
  if (action.type === 'more') {
    if (state.key !== action.key || !canLoadMore(state) || state.status !== 'ready') return state
    return { ...state, more: 'loading', moreMessage: null }
  }

  if (action.type === 'moreCancelled') {
    if (state.status !== 'ready' || state.key !== action.key || state.more !== 'loading') return state
    return { ...state, more: 'idle' }
  }

  if (action.type === 'failed') {
    if (action.page === 1) return { key: action.key, status: 'error', message: action.message, retryable: action.retryable }
    // 더 보기 실패: 받은 목록은 남기고 더 보기만 오류로 둔다. 기다리던 페이지가 아니면 버린다
    if (state.status !== 'ready' || state.key !== action.key || state.more !== 'loading' || action.page !== state.page + 1) return state
    return { ...state, more: 'error', moreMessage: action.message }
  }

  const { data } = action
  if (action.page === 1) {
    return {
      key: action.key,
      status: 'ready',
      items: data.items,
      total: data.total,
      counts: data.counts,
      page: 1,
      pageSize: action.pageSize,
      ended: isEnd(1, action.pageSize, data),
      more: 'idle',
      moreMessage: null,
      publishedAt: data.last_published_at,
    }
  }
  // 더 보기 응답: 지금 조건에서 기다리던 바로 다음 페이지일 때만 붙인다. 조건이 바뀐 뒤에 온 응답과 순서가 맞지 않는 응답은 버린다
  if (state.status !== 'ready' || state.key !== action.key || state.more !== 'loading' || action.page !== state.page + 1) return state
  const seen = new Set(state.items.map(itemKey))
  const fresh = data.items.filter((item) => !seen.has(itemKey(item)))
  return {
    ...state,
    items: [...state.items, ...fresh],
    total: data.total,
    counts: data.counts,
    page: action.page,
    ended: isEnd(action.page, state.pageSize, data),
    more: 'idle',
    moreMessage: null,
  }
}

/** '전체' 칩 숫자: 긍정 + 보통 + 부정. 기타(info)는 평가가 아니라 넣지 않는다(명세 1-4절) */
export function evaluatedTotal(counts: ReviewCounts['sentiment']): number {
  return counts.positive + counts.neutral + counts.negative
}

export interface ReviewPlan {
  /** 긍정·부정·보통 근거 구절 요청을 보낼지 */
  positive: boolean
  negative: boolean
  neutral: boolean
  /** '추천한 사람도…' 문장의 요청 2개를 보낼지 */
  cross: boolean
  /** 리뷰 전체보기를 둘지 */
  all: boolean
}

/**
 * 요소 하나에서 보낼 리뷰 요청. 분석 응답(/analysis)의 건수만 보고 정한다.
 * - 평가 0건이면 아무것도 보내지 않는다(설계서 4-6절 ④). 기타(info)만 있는 요소도 같다:
 *   기타 리뷰를 화면에 보일지는 팀 협의 중이라(정해야할것 79번) 지금은 기타 리뷰를 요청하지 않는다.
 * - 그 감성이 0건이면 그 감성의 구절 요청을 건너뛴다.
 * - '추천한 사람도…' 문장은 한 묶음이 10건 이상이어야 나오므로, 평가가 그보다 적으면 요청하지 않는다.
 * - 건수가 맞지 않는 요소(평가 정보를 표시할 수 없음)는 요청하지 않는다.
 */
export function reviewPlan(counts: AspectCounts, neutralOn: boolean): ReviewPlan {
  if (countsProblem(counts) !== null || counts.evaluated_count === 0) {
    return { positive: false, negative: false, neutral: false, cross: false, all: false }
  }
  return {
    positive: counts.positive_count > 0,
    negative: counts.negative_count > 0,
    neutral: neutralOn && counts.neutral_count > 0,
    cross: counts.evaluated_count >= TENTATIVE.cross.min,
    all: true,
  }
}
