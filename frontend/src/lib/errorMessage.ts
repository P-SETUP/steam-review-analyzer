import { ApiError } from '../api/client'

export type ErrorKind = 'network' | 'invalid' | 'not_found' | 'rate_limited' | 'server' | 'unknown'

export interface ErrorInfo {
  kind: ErrorKind
  /** 화면에 보여 줄 안내 문구 */
  message: string
  /** 같은 요청을 사용자가 다시 시도해 볼 만한지. 잘못된 요청(400·422)과 없는 대상(404)은 다시 보내도 같다 */
  retryable: boolean
}

/**
 * 오류를 화면 안내로 바꾼다.
 * 서버가 준 message는 내부 정보(필드 이름 등)가 섞일 수 있어 화면에 쓰지 않고 콘솔에만 남긴다.
 * 구분은 명세 1-9의 HTTP 상태만 따른다. 다시 시도는 항상 사용자가 직접 누를 때만 한다(자동 재요청 없음).
 */
export function describeError(error: unknown): ErrorInfo {
  if (!(error instanceof ApiError)) {
    return { kind: 'unknown', message: '알 수 없는 문제가 생겼어요. 잠시 후 다시 시도해 주세요.', retryable: true }
  }
  if (error.status === 0) {
    return { kind: 'network', message: '서버에 연결할 수 없어요. 연결 상태를 확인해 주세요.', retryable: true }
  }
  console.warn(`[API ${error.status}] ${error.code ?? '-'}: ${error.message}`)
  if (error.status === 404) return { kind: 'not_found', message: '게임을 찾을 수 없어요.', retryable: false }
  if (error.status === 429) {
    return { kind: 'rate_limited', message: '요청이 너무 많아요. 잠시 후 다시 시도해 주세요.', retryable: true }
  }
  if (error.status >= 500) {
    return { kind: 'server', message: '일시적인 서버 오류가 발생했어요. 다시 시도해 주세요.', retryable: true }
  }
  return { kind: 'invalid', message: '요청 정보를 확인할 수 없어요.', retryable: false }
}

export function userMessage(error: unknown): string {
  return describeError(error).message
}
