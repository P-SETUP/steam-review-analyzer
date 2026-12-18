import { describe, expect, it } from 'vitest'
import { binRange, buildAnalysisModel, exactRate, formatBoundary, sumBins, totalEvaluated } from './analysisBins'
import { analysis, aspect, BINS } from './analysisTestData'

describe('구간 경계 표시', () => {
  it('경계값을 반올림하지 않고 시간과 분으로 적는다', () => {
    expect([0, 45, 60, 1485, 2944, 4404, 61800].map(formatBoundary)).toEqual(['0분', '45분', '1시간', '24시간 45분', '49시간 4분', '73시간 24분', '1,030시간'])
  })

  it('구간은 이상~미만이고 마지막 구간은 상한이 없다', () => {
    expect(binRange(BINS[0])).toBe('0분 ~ 24시간 45분 미만')
    expect(binRange(BINS[1])).toBe('24시간 45분 ~ 49시간 4분 미만')
    expect(binRange(BINS[3])).toBe('73시간 24분 이상')
  })
})

describe('분석 응답 정리', () => {
  const base = analysis([aspect('art', [43, 41, 44, 42], [3, 4, 2, 4], 50)])

  it('구간 이름은 순서대로 1~4구간이고 경계와 리뷰 수는 응답 값이다', () => {
    const model = buildAnalysisModel(base)
    expect(model?.bins.map((bin) => [bin.id, bin.name, bin.reviewCount])).toEqual([
      ['b1', '1구간', 200],
      ['b2', '2구간', 130],
      ['b3', '3구간', 110],
      ['b4', '4구간', 103],
    ])
  })

  it('응답의 구간 순서가 섞여 있어도 시작 시간 순으로 놓고 건수를 구간 ID로 맞춘다', () => {
    const shuffled = { ...base, bins: [BINS[2], BINS[0], BINS[3], BINS[1]] }
    const model = buildAnalysisModel(shuffled)
    expect(model?.bins.map((bin) => bin.id)).toEqual(['b1', 'b2', 'b3', 'b4'])
    expect(model?.aspects.art?.bins.map((counts) => counts.positive)).toEqual([43, 41, 44, 42])
  })

  it('다른 게임의 경계값도 그대로 쓴다(시간을 코드에 넣어 두지 않는다)', () => {
    const other = analysis([], [
      { bin_id: 'b1', min_minutes: 0, max_minutes_exclusive: 90, review_count: 1 },
      { bin_id: 'b2', min_minutes: 90, max_minutes_exclusive: 600, review_count: 2 },
      { bin_id: 'b3', min_minutes: 600, max_minutes_exclusive: 6000, review_count: 3 },
      { bin_id: 'b4', min_minutes: 6000, max_minutes_exclusive: null, review_count: 4 },
    ])
    expect(buildAnalysisModel(other)?.bins.map((bin) => bin.range)).toEqual(['0분 ~ 1시간 30분 미만', '1시간 30분 ~ 10시간 미만', '10시간 ~ 100시간 미만', '100시간 이상'])
  })

  it('구간이 네 개가 아니거나 겹치거나 없으면 확인 불가(null)다', () => {
    expect(buildAnalysisModel({ ...base, bins: BINS.slice(0, 3) })).toBeNull()
    expect(buildAnalysisModel({ ...base, bins: [BINS[0], BINS[0], BINS[2], BINS[3]] })).toBeNull()
    expect(buildAnalysisModel({ bins: null, aspects: null })).toBeNull()
  })

  it('경계가 겹치거나 상한 없는 구간이 마지막이 아니면 확인 불가다', () => {
    const overlap = [BINS[0], { ...BINS[1], min_minutes: 1000 }, BINS[2], BINS[3]]
    const openMiddle = [BINS[0], { ...BINS[1], max_minutes_exclusive: null }, BINS[2], BINS[3]]
    const closedLast = [BINS[0], BINS[1], BINS[2], { ...BINS[3], max_minutes_exclusive: 9000 }]
    for (const bins of [overlap, openMiddle, closedLast]) expect(buildAnalysisModel({ ...base, bins })).toBeNull()
  })

  it('응답에 없거나 두 번 온 속성, 구간이 빠진 속성은 확인 불가(null)이고 0건과 다르다', () => {
    const art = aspect('art', [43, 41, 44, 42], [3, 4, 2, 4], 50)
    const withoutStory = analysis([art]).aspects!.filter((item) => item.aspect_id !== 'story')
    const brokenTech = { ...aspect('tech', [1, 1, 1, 1], [1, 1, 1, 1], 10) }
    brokenTech.bins = brokenTech.bins.slice(0, 3)
    const model = buildAnalysisModel({ bins: BINS, aspects: [...withoutStory.filter((item) => item.aspect_id !== 'tech'), brokenTech, art] })
    expect(model?.aspects.story).toBeNull()
    expect(model?.aspects.art).toBeNull()
    expect(model?.aspects.tech).toBeNull()
    expect(model?.aspects.sound).toMatchObject({ overall: { evaluated: 0 } })
  })
})

describe('복수 구간 합산', () => {
  const model = buildAnalysisModel(analysis([aspect('ui', [10, 0, 5, 5], [0, 90, 5, 5], [10, 90, 20, 20])]))!
  const ui = model.aspects.ui!

  it('건수를 먼저 더한 뒤 비율을 계산한다(구간별 비율의 평균이 아니다)', () => {
    const sum = sumBins(ui, [true, true, false, false])
    expect(sum).toEqual({ positive: 10, neutral: 0, negative: 90, evaluated: 100 })
    expect(exactRate(sum, 'positive')).toBe(10) // 구간별 비율(100%, 0%)의 평균 50%가 아니다
  })

  it('전체를 고르면 네 구간의 합이다', () => {
    expect(sumBins(ui, [true, true, true, true]).evaluated).toBe(140)
    expect(totalEvaluated(ui)).toBe(140)
  })

  it('아무 구간도 고르지 않으면 0건이고 비율은 null이다', () => {
    const none = sumBins(ui, [false, false, false, false])
    expect(none.evaluated).toBe(0)
    expect(exactRate(none, 'negative')).toBeNull()
  })
})
