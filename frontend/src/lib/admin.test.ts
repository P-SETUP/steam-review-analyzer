import { describe, expect, it } from 'vitest'
import { ApiError } from '../api/client'
import type { GameUpdateItem } from '../api/types'
import {
  ADMIN_PAGE_SIZE,
  adminTime,
  newReviewText,
  pageCount,
  pageRangeText,
  statusChangeErrorMessage,
  REQUEST_STATUS_LABEL,
  requesterText,
  runResultText,
  tabOf,
} from './admin'
import { formatKst, UNKNOWN_TIME } from './format'

// 관리자 화면(2026-12-13 FE 담당자 요청). 응답 모양은 명세 v0.3 3-6·3-7("v0.2와 같다")과 v0.1 3-8, 팀 Mock 스키마(backend/schemas/admin.py)로 확인했다.

function item(over: Partial<GameUpdateItem> = {}): GameUpdateItem {
  return {
    app_id: 7,
    name_ko: '시험 게임',
    last_collected_at: '2026-12-04T17:45:00+09:00',
    last_published_at: '2026-12-04T18:15:00+09:00',
    last_new_review_count: 1200,
    last_run_result: 'success',
    open_request_count: 0,
    recent_runs: [],
    ...over,
  }
}

describe('관리자 화면의 글자', () => {
  it('요청 처리 상태는 접수·처리 중·완료', () => {
    expect(REQUEST_STATUS_LABEL).toEqual({ pending: '접수', progress: '처리 중', done: '완료' })
  })

  it('실행 결과는 성공·실패, 실행한 적이 없으면(null) 기록 없음', () => {
    expect(runResultText('success')).toBe('성공')
    expect(runResultText('failed')).toBe('실패')
    expect(runResultText(null)).toBe('기록 없음')
  })

  it('요청자는 anonymous면 비회원. 이 브라우저에서 보낸 요청이면 덧붙인다', () => {
    expect(requesterText('anonymous', false)).toBe('비회원')
    expect(requesterText('anonymous', true)).toBe('비회원 · 이 브라우저에서 보냄')
  })

  it('모르는 요청자 값은 지어내지 않고 알 수 없음으로 적는다', () => {
    expect(requesterText('member', false)).toBe('알 수 없음')
    expect(requesterText('', true)).toBe('알 수 없음 · 이 브라우저에서 보냄')
  })

  it('시각은 KST 표기, 없으면(null) 줄표, 읽을 수 없으면 시각 확인 불가', () => {
    expect(adminTime('2026-12-04T18:15:00+09:00')).toBe('2026.12.04 18:15')
    expect(adminTime('2026-12-04T18:15:00+09:00')).toBe(formatKst('2026-12-04T18:15:00+09:00'))
    expect(adminTime(null)).toBe('—')
    expect(adminTime('아님')).toBe(UNKNOWN_TIME)
  })

  it('최근 성공 신규 리뷰: 성공한 적이 없으면(수집 성공 시각 null) 0건이라고 하지 않고 줄표', () => {
    expect(newReviewText(item())).toBe('1,200건')
    expect(newReviewText(item({ last_new_review_count: 0 }))).toBe('0건')
    expect(newReviewText(item({ last_collected_at: null, last_new_review_count: 0, last_run_result: null }))).toBe('—')
  })
})

describe('요청 목록의 쪽 나누기', () => {
  it('한 쪽은 10건(명세 v0.1 3-8의 기본값)', () => {
    expect(ADMIN_PAGE_SIZE).toBe(10)
  })

  it('쪽 수: 0건이어도 1쪽, 10건 1쪽, 11건 2쪽', () => {
    expect(pageCount(0, 10)).toBe(1)
    expect(pageCount(10, 10)).toBe(1)
    expect(pageCount(11, 10)).toBe(2)
    expect(pageCount(25, 10)).toBe(3)
  })

  it('범위 글자: 전체 N건 중 몇 번째인지', () => {
    expect(pageRangeText(12, 1, 10, 10)).toBe('전체 12건 중 1–10번째')
    expect(pageRangeText(12, 2, 10, 2)).toBe('전체 12건 중 11–12번째')
    expect(pageRangeText(1, 1, 10, 1)).toBe('전체 1건 중 1번째')
    expect(pageRangeText(0, 1, 10, 0)).toBe('전체 0건')
  })

  it('받은 쪽이 비었으면(쪽이 줄어든 경우) 범위 없이 전체 건수만', () => {
    expect(pageRangeText(3, 2, 10, 0)).toBe('전체 3건')
  })
})

describe('관리자 화면의 탭 주소', () => {
  it('?tab=requests만 사용자 요청 관리, 나머지는 게임 업데이트 관리', () => {
    expect(tabOf('requests')).toBe('requests')
    expect(tabOf('games')).toBe('games')
    expect(tabOf(null)).toBe('games')
    expect(tabOf('아무거나')).toBe('games')
  })
})

// 요청 상태 변경 실패 안내(admin-api-spec.md 3절의 오류 표). 401은 화면에서 로그인으로 돌려보내므로 여기서 다루지 않는다
describe('요청 상태 변경 실패 안내', () => {
  it('없는 요청(404), 되돌릴 수 없는 완료(409), 잘못된 상태(422)', () => {
    expect(statusChangeErrorMessage(new ApiError(404, 'REQUEST_NOT_FOUND', ''))).toBe('이 요청을 찾을 수 없어요. 목록을 새로 불러와 주세요.')
    expect(statusChangeErrorMessage(new ApiError(409, 'CONFLICT', ''))).toBe('같은 게임에 처리하지 않은 다른 요청이 있어 완료를 되돌릴 수 없어요.')
    expect(statusChangeErrorMessage(new ApiError(422, 'INVALID_PARAMETER', ''))).toBe('바꿀 수 없는 상태 값이에요.')
  })

  it('서버에 닿지 못함·서버 오류·그 밖', () => {
    expect(statusChangeErrorMessage(new ApiError(0, null, ''))).toBe('서버에 연결할 수 없어요. 연결 상태를 확인해 주세요.')
    expect(statusChangeErrorMessage(new ApiError(503, null, ''))).toBe('일시적인 서버 오류가 발생했어요. 다시 시도해 주세요.')
    expect(statusChangeErrorMessage(new ApiError(400, null, ''))).toBe('상태를 바꾸지 못했어요. 다시 시도해 주세요.')
    expect(statusChangeErrorMessage(new Error('x'))).toBe('상태를 바꾸지 못했어요. 다시 시도해 주세요.')
  })
})
