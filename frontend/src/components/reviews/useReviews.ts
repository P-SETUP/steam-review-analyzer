import { useCallback, useEffect, useState } from 'react'
import { fetchReviews, type ReviewQuery } from '../../api/client'
import { describeError } from '../../lib/errorMessage'
import type { ReviewPage } from '../../api/types'

export type ReviewsState =
  | { status: 'idle' } // 요청하지 않음(enabled가 false)
  | { status: 'loading' }
  | { status: 'ready'; data: ReviewPage }
  | { status: 'error'; message: string; retryable: boolean }

/**
 * 리뷰 한 페이지 조회. 조건이 바뀌면 이전 요청을 취소하고, 늦게 도착한 이전 응답은 버린다.
 * enabled가 false면 요청하지 않는다(평가 0건인 감성의 구절 요청 등, 설계서 4-6절 ④).
 */
export function useReviews(appId: number, query: ReviewQuery, enabled = true): { state: ReviewsState; retry: () => void } {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ key: string; state: ReviewsState } | null>(null)
  const key = JSON.stringify([appId, query, attempt])

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    const [id, params] = JSON.parse(key) as [number, ReviewQuery]
    fetchReviews(id, params, controller.signal)
      .then((data) => {
        // 취소된 요청의 응답이 늦게 와도 지금 화면을 덮어쓰지 않는다
        if (!controller.signal.aborted) setResult({ key, state: { status: 'ready', data } })
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        const { message, retryable } = describeError(error)
        setResult({ key, state: { status: 'error', message, retryable } })
      })
    return () => controller.abort()
  }, [key, enabled])

  const retry = useCallback(() => setAttempt((count) => count + 1), [])
  if (!enabled) return { state: { status: 'idle' }, retry }
  return { state: result?.key === key ? result.state : { status: 'loading' }, retry }
}
