import { useCallback, useEffect, useRef, useState } from 'react'
import { describeError } from '../../lib/errorMessage'

/**
 * 관리자 화면의 조회 상태. 검색·필터를 바꿔 다시 받는 동안에는 이전 결과(previous)를 그대로 두어 표가 깜박이지 않게 한다.
 */
export type QueryState<T> =
  | { status: 'loading'; previous: T | null }
  | { status: 'ready'; data: T }
  | { status: 'error'; message: string; retryable: boolean }

/** 받은 값이 있으면(받는 중이어도 이전 값) 돌려준다 */
export function dataOf<T>(state: QueryState<T>): T | null {
  if (state.status === 'ready') return state.data
  if (state.status === 'loading') return state.previous
  return null
}

/**
 * key가 바뀔 때마다 load를 부른다. key가 null이면 부르지 않는다(이때 상태는 받는 중으로 둔다).
 * 조건이 바뀌면 이전 요청을 취소하고, 늦게 온 이전 응답은 버린다. 다시 시도는 사용자가 누를 때만 한다(자동 재요청 없음).
 */
export function useAdminQuery<T>(
  load: (signal: AbortSignal) => Promise<T>,
  key: string | null,
): { state: QueryState<T>; retry: () => void } {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ key: string; state: QueryState<T> } | null>(null)
  const [last, setLast] = useState<T | null>(null)
  const loadRef = useRef(load)
  useEffect(() => {
    loadRef.current = load
  })
  const fullKey = key === null ? null : `${key}#${attempt}`

  useEffect(() => {
    if (fullKey === null) return
    const controller = new AbortController()
    loadRef.current(controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return
        setResult({ key: fullKey, state: { status: 'ready', data } })
        setLast(data)
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        const { message, retryable } = describeError(error)
        setResult({ key: fullKey, state: { status: 'error', message, retryable } })
      })
    return () => controller.abort()
  }, [fullKey])

  const retry = useCallback(() => setAttempt((count) => count + 1), [])
  if (fullKey !== null && result?.key === fullKey) return { state: result.state, retry }
  return { state: { status: 'loading', previous: last }, retry }
}
