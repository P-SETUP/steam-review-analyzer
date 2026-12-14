import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchGameUpdates, fetchUpdateRequests } from './client'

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
