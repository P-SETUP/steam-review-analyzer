import { describe, expect, it } from 'vitest'
import { formatDate, formatKst, formatPlaytime, UNKNOWN_TIME } from './format'

describe('플레이타임 표시', () => {
  it('1시간 미만은 분으로 적는다', () => {
    expect([0, 15, 59].map(formatPlaytime)).toEqual(['0분', '15분', '59분'])
  })

  it('1시간 이상 2시간 미만은 시간과 분으로 정확히 적는다', () => {
    expect([60, 61, 90, 117, 119].map(formatPlaytime)).toEqual(['1시간', '1시간 1분', '1시간 30분', '1시간 57분', '1시간 59분'])
  })

  it('2시간 미만인 값은 2시간으로 보이지 않는다', () => {
    for (let minutes = 0; minutes < 120; minutes += 1) expect(formatPlaytime(minutes)).not.toBe('2시간')
  })

  it('2시간 이상은 기존 방식이다(10시간 미만은 소수 첫째 자리, 그 이상은 시간 단위)', () => {
    expect([120, 121, 150, 599, 600, 2760, 72000].map(formatPlaytime)).toEqual(['2시간', '2시간', '2.5시간', '10시간', '10시간', '46시간', '1,200시간'])
  })
})

describe('시각 표시', () => {
  it('ISO 시각을 한국 시각으로 적는다', () => {
    expect(formatKst('2026-12-06T12:00:00+09:00')).toBe('2026.12.06 12:00')
    expect(formatDate('2026-12-06T23:30:00+09:00')).toBe('2026.12.06')
  })

  it('날짜로 읽을 수 없는 값은 예외 없이 확인 불가로 적는다 (ISSUE-024)', () => {
    for (const value of [undefined, null, '', '어제', 12]) {
      expect(formatKst(value as unknown as string)).toBe(UNKNOWN_TIME)
      expect(formatDate(value as unknown as string)).toBe(UNKNOWN_TIME)
    }
  })
})
