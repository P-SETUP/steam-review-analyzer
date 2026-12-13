import { useSyncExternalStore } from 'react'
import { postUpdateRequest } from '../api/client'
import type { UpdateRequestCreated } from '../api/types'
import { describeError, type ErrorInfo } from './errorMessage'

// 게임별 업데이트 요청 상태. 화면(컴포넌트)이 아니라 여기에 두어서, 요청 중에 화면을 떠났다 돌아오거나
// 같은 게임의 다른 탭 화면으로 옮겨도 응답 결과가 그대로 반영된다.
// 브라우저를 새로 열면 사라진다(서버에 요청 상태 조회 API가 아직 없다).

export type UpdateRequestState =
  | { status: 'idle' }
  | { status: 'sending' }
  | { status: 'done'; response: UpdateRequestCreated }
  | { status: 'error'; error: ErrorInfo }

const STATUSES: readonly unknown[] = ['pending', 'progress', 'done']

/**
 * 성공 응답이 명세 3-7 형식인지 확인한다. 형식이 다른 값을 화면에 넘기면 시각 표시에서 예외가 나 화면이 멈췄다(ISSUE-024).
 * 형식이 다르면 '접수됐는지 확인하지 못함'으로 다룬다. 다시 요청해도 서버가 미완료 요청을 하나로 유지한다.
 */
export function isUpdateRequestCreated(value: unknown): value is UpdateRequestCreated {
  if (typeof value !== 'object' || value === null) return false
  const body = value as Record<string, unknown>
  return (
    (body.request_id === null || typeof body.request_id === 'string') &&
    typeof body.app_id === 'number' &&
    STATUSES.includes(body.status) &&
    typeof body.requested_at === 'string' &&
    !Number.isNaN(new Date(body.requested_at).getTime()) &&
    typeof body.is_duplicate === 'boolean'
  )
}

const INVALID_RESPONSE: ErrorInfo = { kind: 'unknown', message: '서버 응답을 확인하지 못했어요.', retryable: true }

const IDLE: UpdateRequestState = { status: 'idle' }
const states = new Map<number, UpdateRequestState>()
const listeners = new Set<() => void>()

function set(appId: number, next: UpdateRequestState) {
  states.set(appId, next)
  listeners.forEach((listener) => listener())
}

export function getUpdateRequestState(appId: number): UpdateRequestState {
  return states.get(appId) ?? IDLE
}

export function subscribeUpdateRequests(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/**
 * 업데이트를 요청한다. 보내는 중이거나 이미 접수됐으면 다시 보내지 않는다(연달아 눌러도 POST는 한 번).
 * 다시 보내도 결과가 같을 오류(400·422·404) 뒤에도 보내지 않는다. 그 밖의 오류 뒤에는 사용자가 다시 누르면 보낸다.
 */
export async function requestUpdate(
  appId: number,
  post: (appId: number) => Promise<UpdateRequestCreated> = postUpdateRequest,
): Promise<void> {
  const current = getUpdateRequestState(appId)
  if (current.status === 'sending' || current.status === 'done') return
  if (current.status === 'error' && !current.error.retryable) return
  set(appId, { status: 'sending' })
  try {
    const response: unknown = await post(appId)
    set(appId, isUpdateRequestCreated(response) ? { status: 'done', response } : { status: 'error', error: INVALID_RESPONSE })
  } catch (error) {
    set(appId, { status: 'error', error: describeError(error) })
  }
}

export function useUpdateRequest(appId: number): UpdateRequestState {
  return useSyncExternalStore(
    subscribeUpdateRequests,
    () => getUpdateRequestState(appId),
    () => IDLE,
  )
}

/**
 * 이 브라우저(이 창)에서 새로 접수된 요청의 번호. 관리자 화면의 요청자 칸에 '이 브라우저에서 보냄'을 붙이는 데 쓴다.
 * 이미 있던 요청(중복)은 서버가 번호를 숨기므로(request_id null) 담기지 않는다. 새로고침하면 사라진다
 */
export function sentRequestIds(): ReadonlySet<string> {
  const ids = new Set<string>()
  for (const state of states.values()) {
    if (state.status === 'done' && !state.response.is_duplicate && state.response.request_id) ids.add(state.response.request_id)
  }
  return ids
}

/** 테스트에서만 쓴다 */
export function resetUpdateRequestsForTest() {
  states.clear()
  listeners.clear()
}
