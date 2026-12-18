import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import { describeError, userMessage } from './errorMessage'

describe('오류 안내 문구', () => {
  afterEach(() => vi.restoreAllMocks())

  it('서버가 준 내부 메시지는 화면 문구에 넣지 않는다', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const internal = "Traceback: KeyError 'aspect_id' at services/reviews.py:28"
    for (const status of [400, 422, 429, 500, 503]) {
      const message = userMessage(new ApiError(status, 'INTERNAL_ERROR', internal))
      expect(message).not.toContain('Traceback')
      expect(message).not.toContain('reviews.py')
    }
    expect(userMessage(new ApiError(422, 'INVALID_PARAMETER', '요청 값이 올바르지 않아요: page_size'))).not.toContain('page_size')
  })

  it('연결 실패·서버 오류·그 밖의 오류를 구분한다', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(userMessage(new ApiError(0, null, 'x'))).toContain('연결할 수 없어요')
    expect(userMessage(new ApiError(500, 'INTERNAL_ERROR', 'x'))).toContain('일시적인 서버 오류')
    expect(userMessage(new ApiError(422, 'INVALID_PARAMETER', 'x'))).toContain('요청 정보를 확인할 수 없어요')
    expect(userMessage(new TypeError('boom'))).not.toContain('boom')
  })

  it('내부 메시지는 콘솔에만 남긴다', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    userMessage(new ApiError(500, 'INTERNAL_ERROR', 'db down'))
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('db down'))
  })
})

describe('오류 유형별 안내와 다시 시도 여부', () => {
  afterEach(() => vi.restoreAllMocks())

  it.each([
    [400, 'invalid', '요청 정보를 확인할 수 없어요.', false],
    [422, 'invalid', '요청 정보를 확인할 수 없어요.', false],
    [404, 'not_found', '게임을 찾을 수 없어요.', false],
    [429, 'rate_limited', '요청이 너무 많아요. 잠시 후 다시 시도해 주세요.', true],
    [500, 'server', '일시적인 서버 오류가 발생했어요. 다시 시도해 주세요.', true],
    [503, 'server', '일시적인 서버 오류가 발생했어요. 다시 시도해 주세요.', true],
    [0, 'network', '서버에 연결할 수 없어요. 연결 상태를 확인해 주세요.', true],
  ])('HTTP %i → %s', (status, kind, message, retryable) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(describeError(new ApiError(status, null, 'internal detail'))).toEqual({ kind, message, retryable })
  })

  it('400·422 문구는 다시 시도를 권하지 않는다', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    for (const status of [400, 422]) expect(describeError(new ApiError(status, null, 'x')).message).not.toContain('다시 시도')
  })
})
