import { describe, expect, it } from 'vitest'
import type { AspectCounts } from '../api/types'
import { mineBadges, shownSide, wantTieOf, wantVerdictOf, worryVerdictOf } from './fit'

// 게임 요약 '내 기준으로 본 평가'의 판정(설계서 4-8절 (사), FE 표시 기준. 팀이 합의한 분석 정책이 아니다).
// 평가 건수 = 긍정 + 보통 + 부정(기타 제외). 반올림한 퍼센트가 아니라 건수로 판정한다.

const c = (positive: number, neutral: number, negative: number, info = 0): AspectCounts => ({
  positive_count: positive,
  neutral_count: neutral,
  negative_count: negative,
  evaluated_count: positive + neutral + negative,
  info_count: info,
})

describe('선호 요소 판정', () => {
  it('0건은 평가 없음, 1~9건은 리뷰가 적음, 10건부터 판정한다', () => {
    expect(wantVerdictOf(c(0, 0, 0))).toBe('none')
    expect(wantVerdictOf(c(0, 0, 0, 5))).toBe('none') // 기타만 있어도 평가 없음
    expect(wantVerdictOf(c(1, 0, 0))).toBe('few')
    expect(wantVerdictOf(c(9, 0, 0))).toBe('few')
    expect(wantVerdictOf(c(10, 0, 0))).toBe('great')
    expect(wantVerdictOf(c(20, 5, 4))).toBe('great') // 29건
    expect(wantVerdictOf(c(20, 5, 5))).toBe('great') // 30건
  })

  it('100건에서 (긍정 − 부정)의 경계: 30 이상 / 10 이상 / −10 초과 / −10 이하', () => {
    // 주석의 숫자는 긍정 − 부정
    expect(wantVerdictOf(c(40, 49, 11))).toBe('good') // 29
    expect(wantVerdictOf(c(40, 50, 10))).toBe('great') // 30
    expect(wantVerdictOf(c(41, 49, 10))).toBe('great') // 31
    expect(wantVerdictOf(c(20, 69, 11))).toBe('mixed') // 9
    expect(wantVerdictOf(c(20, 70, 10))).toBe('good') // 10
    expect(wantVerdictOf(c(21, 69, 10))).toBe('good') // 11
    expect(wantVerdictOf(c(11, 69, 20))).toBe('mixed') // −9
    expect(wantVerdictOf(c(10, 70, 20))).toBe('bad') // −10
    expect(wantVerdictOf(c(10, 69, 21))).toBe('bad') // −11
    expect(wantVerdictOf(c(50, 0, 50))).toBe('mixed') // 0
  })

  it('10건에서는 리뷰 1건에 단계가 바뀐다', () => {
    expect(wantVerdictOf(c(3, 7, 0))).toBe('great')
    expect(wantVerdictOf(c(2, 7, 1))).toBe('good')
    expect(wantVerdictOf(c(1, 8, 1))).toBe('mixed')
    expect(wantVerdictOf(c(1, 7, 2))).toBe('bad')
  })

  it('같음, 보통이 대부분, 한쪽 0건', () => {
    expect(wantVerdictOf(c(5, 0, 5))).toBe('mixed')
    expect(wantVerdictOf(c(1, 98, 1))).toBe('mixed')
    expect(wantVerdictOf(c(10, 0, 0))).toBe('great')
    expect(wantVerdictOf(c(0, 0, 10))).toBe('bad')
  })

  it('반올림 함정: 화면 퍼센트로는 30%p지만 실제는 29.7%p (40, 51, 10)', () => {
    expect(wantVerdictOf(c(40, 51, 10))).toBe('good')
  })

  it('기타는 평가 건수에 넣지 않는다', () => {
    expect(wantVerdictOf(c(9, 0, 0, 50))).toBe('few')
  })
})

describe('걱정 요소 판정(부정률)', () => {
  it('0건, 1~9건, 10건', () => {
    expect(worryVerdictOf(c(0, 0, 0))).toBe('none')
    expect(worryVerdictOf(c(0, 0, 1))).toBe('few')
    expect(worryVerdictOf(c(0, 0, 9))).toBe('few')
    expect(worryVerdictOf(c(0, 0, 10))).toBe('bad')
  })

  it('100건에서 부정 25 이하 / 25 초과 50 미만 / 50 이상', () => {
    expect(worryVerdictOf(c(76, 0, 24))).toBe('safe')
    expect(worryVerdictOf(c(75, 0, 25))).toBe('safe')
    expect(worryVerdictOf(c(74, 0, 26))).toBe('some')
    expect(worryVerdictOf(c(51, 0, 49))).toBe('some')
    expect(worryVerdictOf(c(50, 0, 50))).toBe('bad')
    expect(worryVerdictOf(c(49, 0, 51))).toBe('bad')
  })

  it('보통이 많을 때 리뷰 1건 차이로 가장 좋은 말에서 가장 나쁜 말로 건너뛰지 않는다', () => {
    expect(worryVerdictOf(c(5, 70, 25))).toBe('safe')
    expect(worryVerdictOf(c(5, 69, 26))).toBe('some')
    expect(worryVerdictOf(c(10, 45, 45))).toBe('some')
    expect(worryVerdictOf(c(0, 8, 2))).toBe('safe')
    expect(worryVerdictOf(c(10, 0, 0))).toBe('safe')
  })
})

describe('보여 주는 쪽(원 그래프와 선호 문단, 설계서 4-8절 (바))', () => {
  // FE 담당자 결정 2026-12-13(108번): 걱정 요소는 판정 기준(부정 비율)에 맞춰 늘 부정 쪽을 보여 준다.
  // 이전 기대값: shownSide(c(6, 0, 4), 'worry') === 'positive'(많은 쪽, v3 517행)
  it('선호 요소는 긍정과 부정 중 많은 쪽(같으면 긍정). 걱정 요소는 늘 부정', () => {
    expect(shownSide(c(6, 0, 4), 'want')).toBe('positive')
    expect(shownSide(c(4, 0, 6), 'want')).toBe('negative')
    expect(shownSide(c(5, 3, 5), 'want')).toBe('positive')
    expect(shownSide(c(5, 3, 5), 'worry')).toBe('negative')
    expect(shownSide(c(6, 0, 4), 'worry')).toBe('negative')
    expect(shownSide(c(10, 0, 0), 'worry')).toBe('negative')
  })

  it('선호 요소의 동점과 "모두 보통"을 가려낸다(10건 이상일 때만)', () => {
    expect(wantTieOf(c(3, 4, 3))).toBe('tie')
    expect(wantTieOf(c(0, 10, 0))).toBe('allNeutral')
    expect(wantTieOf(c(4, 3, 3))).toBe(null)
    expect(wantTieOf(c(3, 3, 3))).toBe(null) // 9건
    expect(wantTieOf(c(0, 0, 0))).toBe(null)
  })
})

describe("'내가 고른 것 중 가장 좋은·아쉬운 평가' 배지(임시 기준, v3 508~514행)", () => {
  const list = (...items: [string, AspectCounts][]) => items.map(([id, counts]) => ({ id, counts }))

  it('10건 이상인 내 요소 가운데 (긍정 − 부정) ÷ 평가 건수가 가장 큰 것과 가장 작은 것', () => {
    const badges = mineBadges(list(['story', c(55, 3, 4)], ['control_combat', c(45, 3, 65)], ['difficulty', c(67, 3, 45)], ['rules', c(13, 0, 13)]))
    expect(badges).toEqual({ best: 'story', worst: 'control_combat' })
  })

  it('가장 좋은 것도 10%p에 못 미치면 붙이지 않는다. 아쉬운 쪽은 −10%p 이하여야 한다', () => {
    expect(mineBadges(list(['a', c(54, 0, 46)], ['b', c(50, 0, 50)]))).toEqual({ best: null, worst: null }) // +8, 0
    expect(mineBadges(list(['a', c(55, 0, 45)], ['b', c(45, 0, 55)]))).toEqual({ best: 'a', worst: 'b' }) // +10, −10
  })

  it('10건 이상인 내 요소가 2개 미만이면 붙이지 않는다', () => {
    expect(mineBadges(list(['a', c(55, 0, 5)], ['b', c(9, 0, 0)], ['c', c(0, 0, 0)]))).toEqual({ best: null, worst: null })
  })

  it('값이 같으면 앞에 있는 요소(내가 고른 순서)에 붙인다', () => {
    expect(mineBadges(list(['a', c(60, 0, 40)], ['b', c(60, 0, 40)], ['c', c(10, 0, 90)]))).toEqual({ best: 'a', worst: 'c' })
  })
})
