import { describe, expect, it } from 'vitest'
import type { AspectCounts } from '../api/types'
import { countsProblem, gapPointsOf, sharesOf, shownTagsOf, sideCountProblem, summaryStateOf, tierOf, verdictOf } from './aspectStats'

/** 긍정·보통·부정 건수로 집계 한 줄을 만든다. 기타(info)는 평가 건수에 넣지 않는다(명세 1-5절) */
function c(positive: number, neutral: number, negative: number, info = 0): AspectCounts {
  return { positive_count: positive, neutral_count: neutral, negative_count: negative, evaluated_count: positive + neutral + negative, info_count: info }
}

describe('평가 건수별 단계 (명세 1-5절, 설계서 4-8절 (나))', () => {
  it('0건은 비율 없음, 1~9건은 건수만, 10건부터 비율', () => {
    expect([0, 1, 9, 10, 29, 30].map(tierOf)).toEqual(['none', 'few', 'few', 'enough', 'enough', 'enough'])
  })

  it('기타만 있는 요소는 평가 0건이다', () => {
    expect(tierOf(c(0, 0, 0, 5).evaluated_count)).toBe('none')
  })
})

// 2026-12-13 팀 결정(명세 v0.3.1 1-5절)으로 이 묶음의 기대값을 바꿨다.
// 이전(명세 v0.3, 요약·해시태그 공통 30건): 1~9건 'few', 10~29건은 서버가 줘도 숨김('pending'), 30건 이상 null은 'pending·unexpected'.
// 지금: 요약은 3건부터(1~2건 'below', 3건 이상 null은 'missing'), 태그는 요약과 따로 10건부터(shownTagsOf). 0건과 '지어내지 않는다'는 그대로다
describe('요약 자리 (서버는 평가 3건 미만이면 summary를 null로 준다)', () => {
  const summary = '[예시 요약] 요약 문장'
  it('건수 경계: 0, 1, 2 → 없음 / 3, 9, 10, 29, 30 → 서버 요약 그대로', () => {
    expect(summaryStateOf({ overall: c(0, 0, 0), summary: null })).toEqual({ kind: 'none' })
    expect(summaryStateOf({ overall: c(1, 0, 0), summary: null })).toEqual({ kind: 'below' })
    expect(summaryStateOf({ overall: c(1, 0, 1), summary: null })).toEqual({ kind: 'below' })
    for (const counts of [c(2, 0, 1), c(5, 2, 2), c(5, 3, 2), c(20, 4, 5), c(20, 5, 5)]) {
      expect(summaryStateOf({ overall: counts, summary })).toEqual({ kind: 'ready', summary })
    }
  })

  it('3건 미만이면 서버가 요약을 줘도 보이지 않는다(0건 포함)', () => {
    expect(summaryStateOf({ overall: c(0, 0, 0), summary })).toEqual({ kind: 'none' })
    expect(summaryStateOf({ overall: c(1, 0, 0), summary })).toEqual({ kind: 'below' })
    expect(summaryStateOf({ overall: c(1, 0, 1), summary })).toEqual({ kind: 'below' })
  })

  it('3건 이상인데 요약이 null이거나 빈 글자면 요약을 지어내지 않는다. 30건이어도 같다', () => {
    for (const counts of [c(2, 0, 1), c(5, 2, 2), c(5, 3, 2), c(20, 4, 5), c(20, 5, 5), c(55, 3, 4)]) {
      expect(summaryStateOf({ overall: counts, summary: null })).toEqual({ kind: 'missing' })
      expect(summaryStateOf({ overall: counts, summary: '  ' })).toEqual({ kind: 'missing' })
    }
  })
})

describe('보일 태그 (서버는 평가 10건 미만이면 tags를 null로 준다. 요약과 따로 판단한다)', () => {
  const tags = { positive: ['#좋음'], negative: ['#아쉬움'] }
  it('건수 경계: 9건까지는 서버가 줘도 없음, 10건부터 서버 태그 그대로(29·30건도 같다)', () => {
    for (const counts of [c(0, 0, 0), c(2, 0, 1), c(5, 2, 2)]) expect(shownTagsOf({ overall: counts, tags })).toBeNull()
    for (const counts of [c(5, 3, 2), c(20, 4, 5), c(20, 5, 5)]) expect(shownTagsOf({ overall: counts, tags })).toEqual(tags)
  })

  it('서버가 태그를 주지 않았거나 글자가 하나도 없으면 null(지어내지 않는다)', () => {
    expect(shownTagsOf({ overall: c(20, 5, 5), tags: null })).toBeNull()
    expect(shownTagsOf({ overall: c(20, 5, 5), tags: undefined })).toBeNull()
    expect(shownTagsOf({ overall: c(20, 5, 5), tags: { positive: [], negative: [] } })).toBeNull()
  })

  it('한쪽만 있으면 그쪽만, 글자가 아닌 값은 뺀다', () => {
    expect(shownTagsOf({ overall: c(26, 0, 2), tags: { positive: ['#한쪽'], negative: [] } })).toEqual({ positive: ['#한쪽'], negative: [] })
    const mixed = { positive: [3, '', '#남는태그'], negative: null } as unknown as { positive: string[]; negative: string[] }
    expect(shownTagsOf({ overall: c(5, 3, 2), tags: mixed })).toEqual({ positive: ['#남는태그'], negative: [] })
  })
})

describe('서버 건수 확인 (명세 1-5절 132행: 평가 건수 = 긍정 + 보통 + 부정, 2단계 보완 G)', () => {
  it('맞는 건수면 문제없음(null)', () => {
    expect(countsProblem(c(0, 0, 0))).toBeNull()
    expect(countsProblem(c(5, 3, 2, 4))).toBeNull()
  })

  it('평가 건수가 세 감성의 합과 다르면 문제로 본다', () => {
    expect(countsProblem({ ...c(30, 10, 22), evaluated_count: 50 })).not.toBeNull()
  })

  it('음수이거나 정수가 아닌 건수는 문제로 본다', () => {
    expect(countsProblem({ ...c(5, 3, 2), negative_count: -2, evaluated_count: 6 })).not.toBeNull()
    expect(countsProblem({ ...c(5, 3, 2), positive_count: 4.5, evaluated_count: 9.5 })).not.toBeNull()
    expect(countsProblem({ ...c(5, 3, 2), neutral_count: Number.NaN })).not.toBeNull()
  })
})

describe('장점·주의 한 줄의 건수 확인 (2단계 보완 G)', () => {
  it('0 이상의 정수이고 한쪽 건수가 평가 건수를 넘지 않으면 문제없음', () => {
    expect(sideCountProblem(5, 10)).toBeNull()
    expect(sideCountProblem(0, 0)).toBeNull()
    expect(sideCountProblem(10, 10)).toBeNull()
  })

  it('평가 건수보다 크거나, 음수이거나, 정수가 아니면 문제로 본다', () => {
    expect(sideCountProblem(11, 10)).not.toBeNull()
    expect(sideCountProblem(-1, 10)).not.toBeNull()
    expect(sideCountProblem(1.5, 10)).not.toBeNull()
    expect(sideCountProblem(1, -10)).not.toBeNull()
  })
})

describe('다섯 단계 판정 (임시 기준: 차이 10%p 미만 비슷, 40%p 이상 압도적)', () => {
  it('100건에서 차이 9·10·39·40%p와 같음', () => {
    expect(verdictOf(c(50, 9, 41))).toBe('even') // 9%p
    expect(verdictOf(c(50, 10, 40))).toBe('pos1') // 10%p
    expect(verdictOf(c(60, 19, 21))).toBe('pos1') // 39%p
    expect(verdictOf(c(60, 20, 20))).toBe('pos2') // 40%p
    expect(verdictOf(c(40, 20, 40))).toBe('even') // 같음
  })

  it('부정 쪽도 경계가 같다', () => {
    expect(verdictOf(c(41, 9, 50))).toBe('even')
    expect(verdictOf(c(40, 10, 50))).toBe('neg1')
    expect(verdictOf(c(21, 19, 60))).toBe('neg1')
    expect(verdictOf(c(20, 20, 60))).toBe('neg2')
  })

  it('반올림한 퍼센트가 아니라 건수로 판정한다: 101건 중 긍정 50, 부정 40은 9.9%p라 비슷', () => {
    // 화면 숫자는 50%와 40%라 10%p로 보이지만 실제 차이는 9.9%p다
    expect(verdictOf(c(50, 11, 40))).toBe('even')
  })

  it('평가 10건 미만은 판정하지 않는다', () => {
    expect(verdictOf(c(0, 0, 0))).toBeNull()
    expect(verdictOf(c(9, 0, 0))).toBeNull()
    expect(verdictOf(c(10, 0, 0))).toBe('pos2')
  })

  it('보통이 대부분이면 차이가 작아 비슷이다', () => {
    expect(verdictOf(c(1, 98, 1))).toBe('even')
  })
})

describe('그래프의 몫은 반올림 전 값이다', () => {
  it('셋을 더하면 1이고 평가 0건이면 null', () => {
    const s = sharesOf(c(1, 1, 1))!
    expect(s.positive + s.neutral + s.negative).toBeCloseTo(1, 12)
    expect(s.positive).toBeCloseTo(1 / 3, 12)
    expect(sharesOf(c(0, 0, 0))).toBeNull()
  })
})

describe('화면에 적는 차이(%p)', () => {
  it('정수면 그대로, 아니면 소수 첫째 자리에서 버려 판정과 어긋나지 않는다', () => {
    expect(gapPointsOf(c(50, 10, 40))).toBe(10)
    expect(gapPointsOf(c(50, 11, 40))).toBe(9.9) // 9.90…%p: 반올림하면 10%p로 보여 '비슷'과 어긋난다
    expect(gapPointsOf(c(40, 20, 40))).toBe(0)
    expect(gapPointsOf(c(20, 20, 60))).toBe(40)
    expect(gapPointsOf(c(9, 0, 0))).toBeNull()
  })
})
