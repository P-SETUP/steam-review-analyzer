import { useCallback, useEffect, useState } from 'react'
import { ApiError, fetchGame } from '../api/client'
import { parseAppId } from '../lib/appId'
import { describeError } from '../lib/errorMessage'
import type { GameDetail } from '../api/types'

export type GameState =
  | { status: 'loading' }
  | { status: 'ready'; game: GameDetail }
  | { status: 'not_found' }
  | { status: 'error'; message: string; retryable: boolean }

/** 주소의 appId로 게임을 조회한다. 올바른 게임 번호가 아니면 조회하지 않고 '없음'으로 다룬다. */
export function useGame(appIdParam: string | undefined): { state: GameState; retry: () => void } {
  const appId = parseAppId(appIdParam)
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ key: string; state: GameState } | null>(null)
  const key = `${appId}:${attempt}`

  useEffect(() => {
    if (appId === null) return
    const controller = new AbortController()
    fetchGame(appId, controller.signal)
      .then((game) => {
        if (!controller.signal.aborted) setResult({ key, state: { status: 'ready', game } })
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        if (error instanceof ApiError && error.status === 404) {
          setResult({ key, state: { status: 'not_found' } })
        } else {
          const { message, retryable } = describeError(error)
          setResult({ key, state: { status: 'error', message, retryable } })
        }
      })
    return () => controller.abort()
  }, [appId, key])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])

  if (appId === null) return { state: { status: 'not_found' }, retry }
  // 주소나 재시도 횟수가 바뀌면 이전 결과는 버리고 로딩으로 보여 준다
  return { state: result?.key === key ? result.state : { status: 'loading' }, retry }
}
