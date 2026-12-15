import { afterEach, describe, expect, it, vi } from 'vitest'
import { adminLogin, fetchGame, fetchGameUpdates, fetchUpdateRequests, patchUpdateRequestStatus } from './client'

// 관리자 API 요청 주소(명세 v0.3 2장 목록, v0.1 3-8의 검색·필터 이름, 팀 Mock backend/routers/admin.py).
// 서버에는 닿지 않는다. 가짜 fetch가 받은 주소만 본다.

function stubFetch(body: unknown) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}
const urlOf = (mock: ReturnType<typeof stubFetch>) => String((mock.mock.calls[0] as unknown[])[0])

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('관리자 API 요청 주소', () => {
  it('게임별 현황: 조건이 없으면 물음표 없이', async () => {
    const mock = stubFetch({ kpi: { managed_game_count: 0, failed_game_count: 0, open_request_count: 0 }, items: [] })
    await fetchGameUpdates({})
    expect(urlOf(mock)).toMatch(/\/api\/admin\/game-updates$/)
  })

  it('게임별 현황: 검색어(q)와 마지막 실행 결과(result)', async () => {
    const mock = stubFetch({ kpi: { managed_game_count: 0, failed_game_count: 0, open_request_count: 0 }, items: [] })
    await fetchGameUpdates({ q: 'P의 거짓', result: 'failed' })
    expect(urlOf(mock)).toMatch(/\/api\/admin\/game-updates\?q=P%EC%9D%98\+%EA%B1%B0%EC%A7%93&result=failed$/)
  })

  it('게임별 현황: 앞뒤 공백만 있는 검색어는 보내지 않는다', async () => {
    const mock = stubFetch({ kpi: { managed_game_count: 0, failed_game_count: 0, open_request_count: 0 }, items: [] })
    await fetchGameUpdates({ q: '   ' })
    expect(urlOf(mock)).toMatch(/\/api\/admin\/game-updates$/)
  })

  it('요청 목록: 상태, 쪽, 쪽 크기. 빈 검색어는 보내지 않는다', async () => {
    const mock = stubFetch({ total: 0, page: 2, page_size: 10, items: [] })
    await fetchUpdateRequests({ q: '', status: 'pending', page: 2, pageSize: 10 })
    expect(urlOf(mock)).toMatch(/\/api\/admin\/update-requests\?status=pending&page=2&page_size=10$/)
  })

  it('요청 목록: 검색어는 앞뒤 공백을 빼고 보낸다', async () => {
    const mock = stubFetch({ total: 0, page: 1, page_size: 10, items: [] })
    await fetchUpdateRequests({ q: ' 578080 ', page: 1, pageSize: 10 })
    expect(urlOf(mock)).toMatch(/\/api\/admin\/update-requests\?q=578080&page=1&page_size=10$/)
  })

  it('GET으로 부르고 응답 본문을 그대로 돌려준다', async () => {
    const body = { total: 1, page: 1, page_size: 10, items: [{ request_id: 'r', app_id: 7, name_ko: '시험', requested_at: '2026-12-06T21:10:00+09:00', requester_type: 'anonymous', status: 'done' }] }
    const mock = stubFetch(body)
    await expect(fetchUpdateRequests({ page: 1, pageSize: 10 })).resolves.toEqual(body)
    expect((mock.mock.calls[0] as unknown[])[1]).toMatchObject({ method: 'GET' })
  })
})

// 관리자 로그인·요청 상태 변경(admin-api-spec.md 1~3절). 토큰은 시험용 값이다. 서버에는 닿지 않는다
const initOf = (mock: ReturnType<typeof stubFetch>) => (mock.mock.calls[0] as unknown[])[1] as RequestInit
const headerOf = (mock: ReturnType<typeof stubFetch>, name: string) => new Headers(initOf(mock).headers).get(name)

describe('관리자 인증 헤더', () => {
  it('토큰을 넘기면 관리자 GET 2개에 Authorization: Bearer를 붙인다', async () => {
    const games = stubFetch({ kpi: { managed_game_count: 0, failed_game_count: 0, open_request_count: 0 }, items: [] })
    await fetchGameUpdates({}, undefined, 'test-token')
    expect(headerOf(games, 'Authorization')).toBe('Bearer test-token')
    vi.unstubAllGlobals()
    const requests = stubFetch({ total: 0, page: 1, page_size: 10, items: [] })
    await fetchUpdateRequests({ page: 1, pageSize: 10 }, undefined, 'test-token')
    expect(headerOf(requests, 'Authorization')).toBe('Bearer test-token')
  })

  it('토큰이 없으면 헤더를 붙이지 않는다(지금처럼)', async () => {
    const mock = stubFetch({ total: 0, page: 1, page_size: 10, items: [] })
    await fetchUpdateRequests({ page: 1, pageSize: 10 })
    expect(headerOf(mock, 'Authorization')).toBeNull()
  })

  it('사용자용 API에는 관리자 토큰이 붙지 않는다(명세: 사용자용 API는 바뀌지 않음)', async () => {
    const mock = stubFetch({})
    await fetchGame(1091500)
    expect(initOf(mock)).toEqual({ method: 'GET', signal: undefined })
  })
})

describe('POST /api/admin/login', () => {
  it('login_id·password를 JSON 본문으로 보내고 응답을 그대로 돌려준다', async () => {
    const body = { access_token: 'test-token', token_type: 'bearer', expires_at: '2026-12-16T02:30:00+09:00' }
    const mock = stubFetch(body)
    await expect(adminLogin('admin-id', 'pw 입력값')).resolves.toEqual(body)
    expect(urlOf(mock)).toMatch(/\/api\/admin\/login$/)
    expect(initOf(mock).method).toBe('POST')
    expect(headerOf(mock, 'Content-Type')).toBe('application/json')
    expect(headerOf(mock, 'Authorization')).toBeNull()
    expect(JSON.parse(String(initOf(mock).body))).toEqual({ login_id: 'admin-id', password: 'pw 입력값' })
  })

  it('401이면 서버의 code·message를 담은 ApiError', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: { code: 'UNAUTHORIZED', message: '아이디 또는 비밀번호가 올바르지 않아요' } }), { status: 401 })))
    await expect(adminLogin('a', 'b')).rejects.toMatchObject({ status: 401, code: 'UNAUTHORIZED', message: '아이디 또는 비밀번호가 올바르지 않아요' })
  })
})

describe('PATCH /api/admin/update-requests/{request_id}', () => {
  it('status를 JSON 본문으로, 토큰을 헤더로 보내고 바뀐 한 줄을 돌려준다', async () => {
    const row = { request_id: 'r-1', app_id: 1245620, name_ko: '엘든 링', requested_at: '2026-12-14T21:03:11+09:00', requester_type: 'anonymous', status: 'progress' }
    const mock = stubFetch(row)
    await expect(patchUpdateRequestStatus('r-1', 'progress', 'test-token')).resolves.toEqual(row)
    expect(urlOf(mock)).toMatch(/\/api\/admin\/update-requests\/r-1$/)
    expect(initOf(mock).method).toBe('PATCH')
    expect(headerOf(mock, 'Authorization')).toBe('Bearer test-token')
    expect(headerOf(mock, 'Content-Type')).toBe('application/json')
    expect(JSON.parse(String(initOf(mock).body))).toEqual({ status: 'progress' })
  })

  it('요청 번호는 주소에 맞게 바꿔 넣는다', async () => {
    const mock = stubFetch({})
    await patchUpdateRequestStatus('a/b c', 'done', 'test-token')
    expect(urlOf(mock)).toMatch(/\/api\/admin\/update-requests\/a%2Fb%20c$/)
  })

  it('409 CONFLICT는 code를 담은 ApiError', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: { code: 'CONFLICT', message: '다른 미처리 요청이 있어요' } }), { status: 409 })))
    await expect(patchUpdateRequestStatus('r-1', 'pending', 'test-token')).rejects.toMatchObject({ status: 409, code: 'CONFLICT' })
  })
})
