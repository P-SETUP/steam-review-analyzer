import { useCallback, useEffect, useState } from 'react'
import { fetchRecommendations } from '../api/client'
import type { Recommendations } from '../api/types'
import { describeError } from '../lib/errorMessage'
import type { Preferences } from '../lib/preferences'

export type RecommendationState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; data: Recommendations }
  | { status: 'error'; message: string; retryable: boolean }

/** 선호도로 추천 목록을 불러온다. 선호도가 없으면 부르지 않는다(idle). */
export function useRecommendations(preferences: Preferences | null) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ key: string; state: RecommendationState } | null>(null)
  const key = preferences ? `${preferences.positive.join(',')}|${preferences.negative.join(',')}|${attempt}` : null

  useEffect(() => {
    if (!preferences || key === null) return
    const controller = new AbortController()
    fetchRecommendations(preferences.positive, preferences.negative, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setResult({ key, state: { status: 'ready', data } })
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        const { message, retryable } = describeError(error)
        setResult({ key, state: { status: 'error', message, retryable } })
      })
    return () => controller.abort()
    // key가 선호도와 재시도 횟수를 모두 담고 있다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  const state: RecommendationState = key === null ? { status: 'idle' } : result?.key === key ? result.state : { status: 'loading' }
  return { state, retry }
}
