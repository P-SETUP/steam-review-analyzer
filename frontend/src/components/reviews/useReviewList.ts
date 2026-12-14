import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { fetchReviews, type ReviewQuery } from '../../api/client'
import { describeError } from '../../lib/errorMessage'
import { canLoadMore, currentState, loadingState, reviewListReducer, type ReviewListState } from '../../lib/reviewList'

/** 페이지를 뺀 조회 조건. 페이지는 이 훅이 정한다 */
export type ReviewListQuery = Omit<ReviewQuery, 'page' | 'pageSize'>

/**
 * 리뷰 목록 + 더 보기 이어 붙이기(설계서 4-7절). 상태 계산은 lib/reviewList의 reducer가 하고, 여기서는 요청만 다룬다.
 * - 조건(게임·요소·거르기·정렬)이 바뀌면 이전 요청(1페이지와 더 보기 모두)을 취소하고 1페이지부터 다시 받는다.
 * - 취소됐는데도 도착한 응답은 넘기지 않는다. 넘어가더라도 reducer와 currentState가 조건이 다른 응답을 버린다.
 * - 더 보기를 연달아 눌러도 같은 페이지를 두 번 요청하지 않는다.
 * - enabled가 false면 요청하지 않는다(리뷰 전체보기를 펴기 전).
 */
export function useReviewList(
  appId: number,
  query: ReviewListQuery,
  pageSize: number,
  enabled: boolean,
): { state: ReviewListState; loadMore: () => void; retry: () => void } {
  const [attempt, setAttempt] = useState(0)
  const key = JSON.stringify([appId, query, pageSize, attempt])
  const [stored, dispatch] = useReducer(reviewListReducer, key, loadingState)
  const state = currentState(stored, key)
  // 지금 조건의 요청을 취소하는 손잡이. 더 보기 요청도 이것으로 함께 취소한다
  const controllerRef = useRef<AbortController | null>(null)
  // 더 보기 요청이 나가 있는 페이지(조건 key와 함께). 같은 페이지를 두 번 요청하지 않게 막는다
  const pendingRef = useRef<string | null>(null)

  // 아래 effect가 '지금 저장된 상태'를 볼 수 있게 둔다(effect는 적힌 순서대로 실행된다)
  const storedRef = useRef(stored)
  useEffect(() => {
    storedRef.current = stored
  })

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    controllerRef.current = controller
    pendingRef.current = null
    // 이 조건의 목록을 이미 받아 둔 경우(닫았다 다시 열었거나, 다른 조건의 응답이 오기 전에 되돌아옴)에는 다시 받지 않는다.
    // 더 보기로 받아 둔 리뷰가 1페이지로 줄어들지 않고(v3 623행: 접었다 펴도 그대로), 1페이지를 다시 받는 사이에
    // 누른 더 보기가 엇갈려 멈추는 일도 없다.
    const kept = storedRef.current
    if (!(kept.key === key && kept.status === 'ready')) {
      const [id, params] = JSON.parse(key) as [number, ReviewListQuery]
      fetchReviews(id, { ...params, page: 1, pageSize }, controller.signal)
        .then((data) => {
          if (!controller.signal.aborted) dispatch({ type: 'loaded', key, page: 1, pageSize, data })
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return
          const { message, retryable } = describeError(error)
          dispatch({ type: 'failed', key, page: 1, message, retryable })
        })
    }
    return () => {
      controller.abort()
      // 나가 있던 더 보기 요청도 함께 취소됐다. 기다림을 풀어 둔다
      dispatch({ type: 'moreCancelled', key })
    }
  }, [key, pageSize, enabled])

  const loadMore = useCallback(() => {
    const controller = controllerRef.current
    if (!controller || controller.signal.aborted || state.status !== 'ready' || !canLoadMore(state)) return
    const page = state.page + 1
    const pending = `${key}#${page}`
    if (pendingRef.current === pending) return
    pendingRef.current = pending
    const { publishedAt } = state
    dispatch({ type: 'more', key })
    const [id, params] = JSON.parse(key) as [number, ReviewListQuery]
    fetchReviews(id, { ...params, page, pageSize }, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return
        // 받는 사이에 서버 데이터가 바뀌었으면 기록만 남긴다(화면 안내는 백엔드 답을 받은 뒤, 설계서 4-7절 7번)
        if (data.last_published_at !== publishedAt) console.warn(`[리뷰 목록] 더 보기 사이에 반영 시각이 바뀌었어요: ${publishedAt} → ${data.last_published_at}`)
        dispatch({ type: 'loaded', key, page, pageSize, data })
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        const { message, retryable } = describeError(error)
        dispatch({ type: 'failed', key, page, message, retryable })
      })
      .finally(() => {
        if (pendingRef.current === pending) pendingRef.current = null
      })
  }, [key, pageSize, state])

  const retry = useCallback(() => setAttempt((count) => count + 1), [])
  return { state, loadMore, retry }
}
