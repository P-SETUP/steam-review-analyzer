import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import type { UpdateRequestCreated } from '../api/types'
import { getUpdateRequestState, isUpdateRequestCreated, requestUpdate, resetUpdateRequestsForTest, sentRequestIds, subscribeUpdateRequests } from './updateRequests'

const created = (appId: number, duplicate = false): UpdateRequestCreated => ({
  request_id: duplicate ? null : 'id-1',
  app_id: appId,
  status: 'pending',
  requested_at: '2026-12-08T04:00:00+09:00',
  is_duplicate: duplicate,
})

/** 응답 시점을 테스트가 정하는 가짜 POST */
function deferred() {
  let resolve!: (value: UpdateRequestCreated) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<UpdateRequestCreated>((res, rej) => {
    resolve = res
    reject = rej
  })
  const post = vi.fn((appId: number) => {
    void appId
    return promise
  })
  return { post, resolve, reject }
}

describe('게임별 업데이트 요청 상태', () => {
  beforeEach(() => {
    resetUpdateRequestsForTest()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })
  afterEach(() => vi.restoreAllMocks())

  it('처음에는 idle이다', () => {
    expect(getUpdateRequestState(1)).toEqual({ status: 'idle' })
  })

  it('요청 중 화면이 바뀌어도(구독자가 바뀌어도) 응답이 오면 나중 구독자가 알림을 받는다', async () => {
    const { post, resolve } = deferred()
    const first = vi.fn()
    const unsubscribe = subscribeUpdateRequests(first)
    const pending = requestUpdate(7, post)
    expect(getUpdateRequestState(7).status).toBe('sending')
    unsubscribe() // 화면을 떠남
    const second = vi.fn()
    subscribeUpdateRequests(second) // 같은 게임 화면으로 돌아옴
    expect(getUpdateRequestState(7).status).toBe('sending')
    resolve(created(7))
    await pending
    expect(second).toHaveBeenCalledTimes(1)
    expect(first).toHaveBeenCalledTimes(1) // 떠나기 전 'sending' 알림 한 번뿐
    expect(getUpdateRequestState(7)).toMatchObject({ status: 'done', response: { is_duplicate: false } })
  })

  it('중복 응답(200)도 요청 중 상태를 푼다', async () => {
    await requestUpdate(7, async () => created(7, true))
    expect(getUpdateRequestState(7)).toMatchObject({ status: 'done', response: { is_duplicate: true, request_id: null } })
  })

  it.each([
    ['서버 오류 500', new ApiError(500, 'INTERNAL_ERROR', 'db down'), 'server', true],
    ['연결 실패', new ApiError(0, null, 'x'), 'network', true],
    ['요청 과다 429', new ApiError(429, 'TOO_MANY_REQUESTS', 'x'), 'rate_limited', true],
    ['잘못된 요청 422', new ApiError(422, 'INVALID_PARAMETER', 'x'), 'invalid', false],
    ['없는 게임 404', new ApiError(404, 'GAME_NOT_FOUND', 'x'), 'not_found', false],
    ['알 수 없는 예외', new TypeError('boom'), 'unknown', true],
  ])('%s에서도 요청 중 상태가 풀린다', async (_name, error, kind, retryable) => {
    await requestUpdate(7, async () => {
      throw error
    })
    expect(getUpdateRequestState(7)).toMatchObject({ status: 'error', error: { kind, retryable } })
  })

  it('보내는 중에 연달아 눌러도 POST는 한 번이다', async () => {
    const { post, resolve } = deferred()
    const pending = requestUpdate(7, post)
    void requestUpdate(7, post)
    void requestUpdate(7, post)
    resolve(created(7))
    await pending
    expect(post).toHaveBeenCalledTimes(1)
  })

  it('접수된 뒤에는 다시 보내지 않는다', async () => {
    const post = vi.fn(async (appId: number) => created(appId))
    await requestUpdate(7, post)
    await requestUpdate(7, post)
    expect(post).toHaveBeenCalledTimes(1)
  })

  it('다시 시도할 수 있는 오류 뒤에는 사용자가 다시 누를 때만 보낸다(자동 재요청 없음)', async () => {
    const post = vi
      .fn<(appId: number) => Promise<UpdateRequestCreated>>()
      .mockRejectedValueOnce(new ApiError(429, 'TOO_MANY_REQUESTS', 'x'))
      .mockResolvedValueOnce(created(7))
    await requestUpdate(7, post)
    expect(post).toHaveBeenCalledTimes(1) // 실패 뒤 저절로 다시 보내지 않는다
    expect(getUpdateRequestState(7).status).toBe('error')
    await requestUpdate(7, post)
    expect(post).toHaveBeenCalledTimes(2)
    expect(getUpdateRequestState(7).status).toBe('done')
  })

  it('다시 보내도 같을 오류(422·404) 뒤에는 보내지 않는다', async () => {
    const post = vi.fn(async () => {
      throw new ApiError(422, 'INVALID_PARAMETER', 'x')
    })
    await requestUpdate(7, post)
    await requestUpdate(7, post)
    expect(post).toHaveBeenCalledTimes(1)
  })

  it('게임마다 상태가 따로다', async () => {
    const slow = deferred()
    const pending = requestUpdate(7, slow.post)
    await requestUpdate(8, async () => {
      throw new ApiError(500, null, 'x')
    })
    expect(getUpdateRequestState(7).status).toBe('sending')
    expect(getUpdateRequestState(8).status).toBe('error')
    expect(getUpdateRequestState(9).status).toBe('idle')
    slow.resolve(created(7))
    await pending
    expect(getUpdateRequestState(7).status).toBe('done')
    expect(getUpdateRequestState(8).status).toBe('error')
  })

  it('서버 내부 메시지는 상태의 안내 문구에 들어가지 않는다', async () => {
    await requestUpdate(7, async () => {
      throw new ApiError(500, 'INTERNAL_ERROR', 'Traceback: db down')
    })
    expect(JSON.stringify(getUpdateRequestState(7))).not.toContain('Traceback')
  })
})

describe('업데이트 요청 성공 응답의 형식 확인 (ISSUE-024)', () => {
  beforeEach(() => resetUpdateRequestsForTest())

  it('명세 3-7 형식은 새 접수와 중복 모두 받아들인다', () => {
    expect(isUpdateRequestCreated(created(7))).toBe(true)
    expect(isUpdateRequestCreated(created(7, true))).toBe(true)
  })

  it('한 번 더 감싼 응답, 시각 누락, 날짜가 아닌 시각, 모르는 상태는 받아들이지 않는다', () => {
    expect(isUpdateRequestCreated({ data: created(7) })).toBe(false)
    expect(isUpdateRequestCreated({ ...created(7), requested_at: undefined })).toBe(false)
    expect(isUpdateRequestCreated({ ...created(7), requested_at: '어제' })).toBe(false)
    expect(isUpdateRequestCreated({ ...created(7), status: 'queued' })).toBe(false)
    expect(isUpdateRequestCreated(null)).toBe(false)
  })

  it('형식이 다른 성공 응답은 접수 완료로 표시하지 않고, 다시 시도할 수 있는 오류로 둔다', async () => {
    await requestUpdate(7, async () => ({ data: created(7) }) as unknown as UpdateRequestCreated)
    expect(getUpdateRequestState(7)).toMatchObject({ status: 'error', error: { kind: 'unknown', retryable: true } })
    await requestUpdate(7, async () => created(7))
    expect(getUpdateRequestState(7)).toMatchObject({ status: 'done' })
  })
})

describe('이 브라우저에서 보낸 요청 번호(관리자 화면의 요청자 칸, 2026-12-13)', () => {
  beforeEach(() => resetUpdateRequestsForTest())

  it('처음에는 비어 있다', () => {
    expect(sentRequestIds().size).toBe(0)
  })

  it('새로 접수된 요청의 번호만 담는다', async () => {
    await requestUpdate(7, async () => ({ ...created(7), request_id: 'new-7' }))
    await requestUpdate(8, async () => ({ ...created(8), request_id: 'new-8' }))
    expect([...sentRequestIds()].sort()).toEqual(['new-7', 'new-8'])
  })

  it('이미 있던 요청(중복, request_id null)과 실패한 요청은 담지 않는다', async () => {
    await requestUpdate(7, async () => created(7, true))
    await requestUpdate(8, async () => {
      throw new ApiError(500, 'INTERNAL_ERROR', 'down')
    })
    expect(sentRequestIds().size).toBe(0)
  })
})
