import { describe, expect, it } from 'vitest'
import { steamRateOf } from './steamScore'

// Steam 추천율: 서버가 준 추천 수 ÷ 전체 수(명세 3-2절 384행). FE는 나누기만 한다.
describe('Steam 추천율 계산(명세 3-2절 steam_score)', () => {
  const item = (positive: number, total: number) => ({ positive_count: positive, negative_count: total - positive, total_count: total, label: 'Very Positive' })

  it('추천 수 ÷ 전체 수를 반올림한 %와 전체 수를 돌려준다', () => {
    // 팀 Mock의 P의 거짓 한국어 리뷰: 5,354 ÷ 5,789 = 92.49%
    expect(steamRateOf(item(5354, 5789))).toEqual({ percent: 92, total: 5789 })
    expect(steamRateOf(item(1, 2))).toEqual({ percent: 50, total: 2 })
    expect(steamRateOf(item(0, 10))).toEqual({ percent: 0, total: 10 })
    expect(steamRateOf(item(10, 10))).toEqual({ percent: 100, total: 10 })
  })

  it('값이 없거나 전체가 0건이면 null(비율을 지어내지 않는다)', () => {
    expect(steamRateOf(null)).toBeNull()
    expect(steamRateOf(undefined)).toBeNull()
    expect(steamRateOf(item(0, 0))).toBeNull()
  })

  it('건수가 맞지 않으면 null(추천 수가 전체보다 큼, 음수, 정수가 아님, 숫자가 아님)', () => {
    expect(steamRateOf(item(11, 10))).toBeNull()
    expect(steamRateOf(item(-1, 10))).toBeNull()
    expect(steamRateOf(item(1.5, 10))).toBeNull()
    expect(steamRateOf({ positive_count: '5', negative_count: 0, total_count: 10, label: '' } as unknown as Parameters<typeof steamRateOf>[0])).toBeNull()
  })
})
