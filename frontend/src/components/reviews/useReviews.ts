import { useCallback, useEffect, useState } from 'react'
import { fetchReviews, type ReviewQuery } from '../../api/client'
import { describeError } from '../../lib/errorMessage'
import type { ReviewPage } from '../../api/types'

export type ReviewsState =
  | { status: 'loading' }
  | { status: 'ready'; data: ReviewPage }
  | { status: 'error'; message: string; retryable: boolean }

/** 조건이 바뀌면 이전 요청을 취소하고, 늦게 도착한 이전 응답은 버린다. */
export function useReviews(appId: number, query: ReviewQuery): { state: ReviewsState; retry: () => void } {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ key: string; state: ReviewsState } | null>(null)
  const key = JSON.stringify([appId, query, attempt])

  useEffect(() => {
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
  }, [key])

  const retry = useCallback(() => setAttempt((count) => count + 1), [])
  return { state: result?.key === key ? result.state : { status: 'loading' }, retry }
}
