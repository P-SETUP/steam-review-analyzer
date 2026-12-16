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

/** 선호도를 요청 조건 글자로. 순서가 순위라서 순서까지 같아야 같은 조건이다 */
function preferenceKey(preferences: Preferences): string {
  return `${preferences.positive.join(',')}|${preferences.negative.join(',')}`
}

// 마지막으로 받은 추천 응답 하나(설계서 4-4절의 예외). 게임 화면에서 뒤로 왔을 때 같은 선호도면 다시 요청하지 않는다.
// 성공한 응답만 기억한다. 새로고침하면 사라진다. 선호도가 다르면 쓰지 않는다.
let lastResponse: { key: string; data: Recommendations } | null = null

/** 테스트용: 기억한 응답을 지운다 */
export function forgetRecommendationsForTest() {
  lastResponse = null
}

/**
 * 선호도로 추천 목록을 불러온다. 선호도가 없으면 부르지 않는다(idle).
 * 선호도가 바뀌면 이전 요청을 취소하고, 늦게 온 이전 응답은 버린다(응답마다 요청 조건을 붙여 지금 조건과 비교).
 */
export function useRecommendations(preferences: Preferences | null) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ key: string; state: RecommendationState } | null>(null)
  const prefsKey = preferences ? preferenceKey(preferences) : null
  const key = prefsKey === null ? null : `${prefsKey}|${attempt}`
  // 다시 시도(attempt > 0)는 기억한 응답을 쓰지 않고 새로 요청한다
  const remembered = prefsKey !== null && attempt === 0 && lastResponse?.key === prefsKey ? lastResponse.data : null

  useEffect(() => {
    if (!preferences || key === null || prefsKey === null || remembered) return
    const controller = new AbortController()
    fetchRecommendations(preferences.positive, preferences.negative, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return
        lastResponse = { key: prefsKey, data }
        setResult({ key, state: { status: 'ready', data } })
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        const { message, retryable } = describeError(error)
        setResult({ key, state: { status: 'error', message, retryable } })
      })
    return () => controller.abort()
    // key가 선호도와 재시도 횟수를 모두 담고 있다. remembered는 key가 같으면 바뀌지 않는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, remembered !== null])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  let state: RecommendationState
  if (key === null) state = { status: 'idle' }
  else if (result?.key === key) state = result.state
  else if (remembered) state = { status: 'ready', data: remembered }
  else state = { status: 'loading' }
  return { state, retry }
}
