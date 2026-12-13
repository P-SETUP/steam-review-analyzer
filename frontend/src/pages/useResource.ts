import { useCallback, useEffect, useState } from 'react'
import { describeError } from '../lib/errorMessage'

export type ResourceState<T> =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; data: T }
  | { status: 'error'; message: string; retryable: boolean }

/**
 * 게임 하나에 딸린 조회(지금은 요소별 집계 /analysis). appId가 null이면 조회하지 않는다(idle).
 * 게임이 바뀌면 이전 요청을 취소하고, 늦게 온 이전 응답은 버린다. fetcher는 모듈 함수처럼 바뀌지 않는 것을 넘긴다.
 */
export function useResource<T>(
  fetcher: (appId: number, signal: AbortSignal) => Promise<T>,
  appId: number | null,
): { state: ResourceState<T>; retry: () => void } {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ key: string; state: ResourceState<T> } | null>(null)
  const key = `${appId}:${attempt}`

  useEffect(() => {
    if (appId === null) return
    const controller = new AbortController()
    fetcher(appId, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setResult({ key, state: { status: 'ready', data } })
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        const { message, retryable } = describeError(error)
        setResult({ key, state: { status: 'error', message, retryable } })
      })
    return () => controller.abort()
  }, [fetcher, appId, key])

  const retry = useCallback(() => setAttempt((count) => count + 1), [])
  if (appId === null) return { state: { status: 'idle' }, retry }
  return { state: result?.key === key ? result.state : { status: 'loading' }, retry }
}
