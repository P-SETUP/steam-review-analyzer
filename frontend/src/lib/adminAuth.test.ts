import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import { clearAdminSession, loginErrorMessage, readAdminSession, saveAdminSession } from './adminAuth'

// 관리자 로그인 정보 보관(admin-api-spec.md 1절: 토큰은 sessionStorage(제안), 로그아웃 = 저장한 토큰 지우기,
// 401이면 토큰을 지우고 로그인 화면으로). 실제 브라우저 저장소 대신 가짜 저장소를 넘겨 본다. 토큰 값은 시험용이다.

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  return {
    getItem: vi.fn((key: string) => data.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => void data.set(key, value)),
    removeItem: vi.fn((key: string) => void data.delete(key)),
    data,
  }
}
const NOW = Date.parse('2026-12-15T18:00:00+09:00')

describe('관리자 로그인 정보 보관', () => {
  it('저장한 토큰과 만료 시각을 다시 읽는다', () => {
    const store = fakeStorage()
    saveAdminSession({ token: 'test-token', expiresAt: '2026-12-16T02:00:00+09:00' }, store)
    expect(readAdminSession(NOW, store)).toEqual({ token: 'test-token', expiresAt: '2026-12-16T02:00:00+09:00' })
  })

  it('만료 시각이 지났으면 없는 것으로 보고 지운다', () => {
    const store = fakeStorage()
    saveAdminSession({ token: 'old-token', expiresAt: '2026-12-15T17:59:59+09:00' }, store)
    expect(readAdminSession(NOW, store)).toBeNull()
    expect(store.data.size).toBe(0)
  })

  it('만료 시각을 읽을 수 없으면 토큰을 그대로 두고 서버(401)에 판단을 맡긴다', () => {
    const store = fakeStorage()
    saveAdminSession({ token: 'test-token', expiresAt: '알 수 없음' }, store)
    expect(readAdminSession(NOW, store)?.token).toBe('test-token')
  })

  it('저장값이 깨졌거나 토큰이 비었으면 없는 것으로 보고 지운다', () => {
    for (const raw of ['{', '{"token":""}', '[]', 'null']) {
      const store = fakeStorage({ 'setup.admin.session': raw })
      expect(readAdminSession(NOW, store)).toBeNull()
      expect(store.data.size).toBe(0)
    }
  })

  it('로그아웃(지우기) 뒤에는 없다', () => {
    const store = fakeStorage()
    saveAdminSession({ token: 'test-token', expiresAt: '2026-12-16T02:00:00+09:00' }, store)
    clearAdminSession(store)
    expect(readAdminSession(NOW, store)).toBeNull()
  })

  it('저장소를 쓸 수 없는 환경(서버 렌더링 등)에서는 오류 없이 로그인 전으로 본다', () => {
    expect(readAdminSession(NOW, null)).toBeNull()
    expect(() => saveAdminSession({ token: 't', expiresAt: '' }, null)).not.toThrow()
    expect(() => clearAdminSession(null)).not.toThrow()
  })
})

describe('로그인 실패 안내', () => {
  it('401이면 서버 message를 그대로 보여 준다(명세 2절). 아이디·비밀번호 중 어느 쪽인지 알려 주지 않는다', () => {
    expect(loginErrorMessage(new ApiError(401, 'UNAUTHORIZED', '아이디 또는 비밀번호가 올바르지 않아요'))).toBe('아이디 또는 비밀번호가 올바르지 않아요')
  })

  it('401인데 message가 서버 형식이 아니면 같은 뜻의 기본 문구', () => {
    expect(loginErrorMessage(new ApiError(401, null, '요청에 실패했어요. (HTTP 401)'))).toBe('아이디 또는 비밀번호가 올바르지 않아요')
  })

  it('필드 누락(422)', () => {
    expect(loginErrorMessage(new ApiError(422, 'INVALID_PARAMETER', '요청 값이 올바르지 않아요: password'))).toBe('아이디와 비밀번호를 모두 입력해 주세요.')
  })

  it('서버에 닿지 못함·서버 오류·그 밖', () => {
    expect(loginErrorMessage(new ApiError(0, null, ''))).toBe('서버에 연결할 수 없어요. 연결 상태를 확인해 주세요.')
    expect(loginErrorMessage(new ApiError(500, null, ''))).toBe('일시적인 서버 오류가 발생했어요. 다시 시도해 주세요.')
    expect(loginErrorMessage(new ApiError(404, null, ''))).toBe('로그인하지 못했어요. 잠시 후 다시 시도해 주세요.')
    expect(loginErrorMessage(new Error('x'))).toBe('로그인하지 못했어요. 잠시 후 다시 시도해 주세요.')
  })
})
