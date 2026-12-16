import { ApiError } from '../api/client'
import { describeError } from './errorMessage'

// 관리자 로그인 정보 보관(experiments/admin-api-spec.md 1절, 2026-12-15 백엔드 제안).
// - 토큰은 sessionStorage에 둔다(제안). 이 창(탭)을 닫으면 사라진다
// - 로그아웃 API는 없다. 저장한 토큰을 지우면 로그아웃이다
// - 토큰이 없거나 만료되면 서버가 401을 준다. 화면은 토큰을 지우고 로그인 화면으로 돌아간다
// 로그인 성공 여부는 서버만 판단한다. 아이디·비밀번호를 코드에 두지 않고, 토큰을 화면·콘솔에 내보내지 않는다.

const KEY = 'setup.admin.session'

export interface AdminSession {
  token: string
  /** 서버가 준 expires_at 그대로 */
  expiresAt: string
}

/** 이 일에 쓰는 저장소 기능만. 시험에서는 가짜를 넘긴다 */
export type SessionStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/** 브라우저의 sessionStorage. 쓸 수 없는 환경(서버 렌더링, 저장소 막힘)이면 null */
function browserStore(): SessionStore | null {
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

export function saveAdminSession(session: AdminSession, store: SessionStore | null = browserStore()): void {
  try {
    store?.setItem(KEY, JSON.stringify(session))
  } catch {
    // 저장하지 못하면 이 화면이 열려 있는 동안만 로그인 상태가 유지된다
  }
}

export function clearAdminSession(store: SessionStore | null = browserStore()): void {
  try {
    store?.removeItem(KEY)
  } catch {
    // 지울 수 없는 저장소면 할 일이 없다
  }
}

/**
 * 저장한 로그인 정보. 없거나, 깨졌거나, 서버가 준 만료 시각이 지났으면 지우고 null.
 * 만료 시각을 읽을 수 없으면 그대로 두고 서버의 401에 맡긴다(FE가 만료를 지어내지 않는다)
 */
export function readAdminSession(now: number = Date.now(), store: SessionStore | null = browserStore()): AdminSession | null {
  let raw: string | null
  try {
    raw = store?.getItem(KEY) ?? null
  } catch {
    return null
  }
  if (raw === null) return null
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    value = null
  }
  const session = value as Partial<AdminSession> | null
  if (!session || typeof session !== 'object' || typeof session.token !== 'string' || session.token === '') {
    clearAdminSession(store)
    return null
  }
  const expiresAt = typeof session.expiresAt === 'string' ? session.expiresAt : ''
  const until = Date.parse(expiresAt)
  if (!Number.isNaN(until) && until <= now) {
    clearAdminSession(store)
    return null
  }
  return { token: session.token, expiresAt }
}

const WRONG_ACCOUNT = '아이디 또는 비밀번호가 올바르지 않아요'

/**
 * 로그인 실패 안내. 401이면 서버 message를 그대로 보여 준다(명세 2절: 어느 쪽이 틀렸는지 알려 주지 않는다).
 * 서버 형식이 아니면 같은 뜻의 기본 문구. 연결·서버 오류는 다른 화면과 같은 문구(describeError)
 */
export function loginErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return error.code === 'UNAUTHORIZED' && error.message ? error.message : WRONG_ACCOUNT
    if (error.status === 422) return '아이디와 비밀번호를 모두 입력해 주세요.'
    if (error.status === 0 || error.status === 429 || error.status >= 500) return describeError(error).message
  }
  return '로그인하지 못했어요. 잠시 후 다시 시도해 주세요.'
}
