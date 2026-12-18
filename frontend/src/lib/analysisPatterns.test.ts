import { describe, expect, it } from 'vitest'
import type { AspectId } from '../constants/aspects'
import { buildAnalysisModel } from './analysisBins'
import { findPatterns, judgeAspect, rateSpan, type PatternTone } from './analysisPatterns'
import { analysis, aspect } from './analysisTestData'

const model = (...aspects: ReturnType<typeof aspect>[]) => buildAnalysisModel(analysis(aspects))!
const verdict = (item: ReturnType<typeof aspect>, tone: PatternTone = 'positive') => {
  const result = judgeAspect(model(item), item.aspect_id, tone)
  return result.status === 'pattern' ? result.pattern.kind : result.status
}
/** 구간마다 평가 100건이라 건수가 곧 % */
const positive = (values: number[], id: AspectId = 'art') => aspect(id, values, [0, 0, 0, 0])
const negative = (values: number[], id: AspectId = 'tech') => aspect(id, [0, 0, 0, 0], values)

// Mock 9999003의 /analysis 응답(구간당 평가 50건으로 설계, mock-guide.md '평가 패턴' 표)
const MOCK = [
  aspect('art', [43, 41, 44, 42], [3, 4, 2, 4], 50),
  aspect('tech', [15, 14, 16, 13], [30, 31, 29, 33], 50),
  aspect('content', [35, 36, 20, 22], [7, 6, 20, 18], 50),
  aspect('progression', [37, 28, 28, 37], [7, 15, 15, 7], 50),
  aspect('story', [25, 29, 33, 37], [15, 12, 9, 6], 50),
  aspect('difficulty', [30, 27, 31, 29], [10, 13, 9, 11], 50),
  aspect('sound', [21, 18, 15, 9], [3, 2, 2, 1], [30, 25, 22, 12]),
]

describe('평가 패턴: mock-guide의 9999003 기대 결과', () => {
  const mock = model(...MOCK)

  it('속성별 판정이 기대와 같다', () => {
    const kind = (id: AspectId, tone: PatternTone) => {
      const result = judgeAspect(mock, id, tone)
      return result.status === 'pattern' ? result.pattern.kind : result.status
    }
    expect(kind('art', 'positive')).toBe('all_positive')
    expect(kind('tech', 'negative')).toBe('all_negative')
    expect(kind('content', 'positive')).toBe('adjacent_gap')
    expect(kind('progression', 'positive')).toBe('middle_dip')
    expect(kind('story', 'positive')).toBe('trend')
    expect(kind('difficulty', 'positive')).toBe('none')
    expect(kind('difficulty', 'negative')).toBe('none')
    expect(kind('sound', 'positive')).toBe('held') // 4구간 12건 < 20건
    expect(kind('multiplayer', 'positive')).toBe('no_evaluation')
  })

  it('추가 평가 특징은 규칙 순서대로 유형별 대표 속성 하나씩이다', () => {
    const found = findPatterns(mock, ['art', 'tech', 'content', 'progression', 'story', 'difficulty', 'sound'])
    expect(found.map((pattern) => [pattern.id, pattern.kind, pattern.tone])).toEqual([
      ['art', 'all_positive', 'positive'],
      ['tech', 'all_negative', 'negative'],
      ['content', 'adjacent_gap', 'positive'],
      ['progression', 'middle_dip', 'positive'],
      ['story', 'trend', 'positive'],
    ])
  })

  it('인접 구간 차이는 차이가 가장 큰 두 구간과 %p를 알려 준다', () => {
    const content = findPatterns(mock, ['content'], ['positive'])[0]
    expect(content).toMatchObject({ gapAt: 1, bin: 2, description: '2구간과 3구간의 긍정률이 32%p 차이 나요.' })
  })

  it('선택한 속성을 빼고 찾으면 그 속성의 패턴은 나오지 않는다', () => {
    expect(findPatterns(mock, ['content', 'story']).map((pattern) => pattern.id)).toEqual(['content', 'story'])
  })
})

describe('평가 패턴: 최소 평가 건수', () => {
  it('네 구간 모두 20건 이상이어야 판정한다(19건이 하나라도 있으면 보류)', () => {
    expect(verdict(aspect('art', [18, 18, 18, 18], [0, 0, 0, 0], [20, 20, 20, 20]))).toBe('all_positive')
    expect(verdict(aspect('art', [18, 18, 18, 17], [0, 0, 0, 0], [20, 20, 20, 19]))).toBe('held')
  })

  it('평가가 한 건도 없으면 보류가 아니라 평가 없음이다', () => {
    expect(verdict(aspect('art', [0, 0, 0, 0], [0, 0, 0, 0], 0))).toBe('no_evaluation')
  })

  it('일부 구간만 0건이면 보류다', () => {
    expect(verdict(aspect('art', [40, 40, 40, 0], [0, 0, 0, 0], [50, 50, 50, 0]))).toBe('held')
  })

  it('응답에서 확인하지 못한 속성은 확인 불가다', () => {
    const broken = buildAnalysisModel({ ...analysis([]), aspects: analysis([]).aspects!.filter((item) => item.aspect_id !== 'art') })!
    expect(judgeAspect(broken, 'art', 'positive').status).toBe('unresolved')
  })
})

describe('평가 패턴: 경계값(임시 기준)', () => {
  it('모든 구간 긍정: 최솟값 75% 이상, 최대–최소 15%p 이하', () => {
    expect(verdict(positive([75, 80, 90, 85]))).toBe('all_positive')
    expect(verdict(positive([74, 80, 85, 80]))).toBe('none')
    expect(verdict(positive([75, 80, 91, 85]))).toBe('none') // 차이 16%p
  })

  it('모든 구간 부정률 높음: 최솟값 50% 이상, 최대–최소 15%p 이하', () => {
    expect(verdict(negative([50, 55, 65, 60]), 'negative')).toBe('all_negative')
    expect(verdict(negative([49, 55, 60, 60]), 'negative')).toBe('none')
    expect(verdict(negative([50, 55, 66, 60]), 'negative')).toBe('none')
  })

  it('인접 구간 차이: 20%p 이상', () => {
    expect(verdict(positive([50, 70, 70, 70]))).toBe('adjacent_gap')
    expect(verdict(positive([50, 69, 69, 69]))).toBe('none')
    expect(verdict(positive([50, 71, 71, 71]))).toBe('adjacent_gap')
    expect(verdict(negative([40, 20, 20, 20]), 'negative')).toBe('adjacent_gap')
  })

  it('중간 구간 긍정률 낮음: 양 끝 중 낮은 값 − 가운데 중 높은 값이 15%p 이상', () => {
    expect(verdict(positive([70, 55, 55, 70]))).toBe('middle_dip')
    expect(verdict(positive([70, 56, 56, 70]))).toBe('none')
    expect(verdict(positive([70, 54, 55, 71]))).toBe('middle_dip')
  })

  it('중간 구간 패턴은 긍정률에만 있다', () => {
    expect(verdict(negative([40, 25, 25, 40]), 'negative')).toBe('none')
  })

  it('일정한 방향: 최대–최소 15%p 이상이고 이웃 구간 변화가 모두 3%p 이상 같은 방향', () => {
    expect(verdict(positive([50, 55, 60, 65]))).toBe('trend')
    expect(verdict(positive([65, 60, 55, 50]))).toBe('trend')
    expect(verdict(positive([50, 55, 60, 64]))).toBe('none') // 차이 14%p
    expect(verdict(positive([50, 52, 60, 66]))).toBe('none') // 한 곳의 변화가 2%p
    expect(verdict(positive([50, 53, 56, 65]))).toBe('trend') // 변화 3%p는 포함
    expect(verdict(positive([50, 58, 55, 66]))).toBe('none') // 방향이 섞임
  })

  it('반올림 전 비율로 비교한다(74.5%는 75%가 아니다)', () => {
    expect(verdict(aspect('art', [149, 149, 149, 149], [0, 0, 0, 0], 200))).toBe('none')
    expect(verdict(aspect('art', [150, 150, 150, 150], [0, 0, 0, 0], 200))).toBe('all_positive')
    expect(verdict(aspect('art', [100, 139, 139, 139], [0, 0, 0, 0], 200))).toBe('none') // 차이 19.5%p
  })
})

describe('평가 패턴: 적용 순서와 대표 선정', () => {
  it('앞 규칙에 먼저 해당하면 뒤 규칙은 보지 않는다', () => {
    expect(verdict(positive([90, 75, 75, 90]))).toBe('all_positive') // 중간 구간 조건도 채우지만 1번이 먼저
    expect(verdict(positive([100, 80, 80, 100]))).toBe('adjacent_gap') // 3번이 4번보다 먼저
    expect(verdict(positive([40, 60, 80, 100]))).toBe('adjacent_gap') // 3번이 5번보다 먼저
  })

  it('같은 유형의 후보가 여럿이면 점수가 가장 높은 속성 하나만 뽑는다', () => {
    const many = model(positive([80, 80, 80, 80], 'art'), positive([90, 90, 90, 90], 'story'), positive([85, 85, 85, 85], 'sound'))
    expect(findPatterns(many, ['art', 'story', 'sound']).map((pattern) => pattern.id)).toEqual(['story'])
  })

  it('한 속성은 한 번만 뽑힌다', () => {
    const both = model(aspect('content', [70, 72, 40, 44], [14, 12, 40, 36]))
    const found = findPatterns(both, ['content'])
    expect(found).toHaveLength(1)
    expect(found[0]).toMatchObject({ kind: 'adjacent_gap', tone: 'positive' }) // 긍정률 차이 32%p > 부정률 28%p
  })

  it('긍정률과 부정률의 차이가 같으면 부정률 쪽을 고른다', () => {
    const tie = model(aspect('content', [70, 40, 40, 40], [10, 40, 40, 40]))
    expect(findPatterns(tie, ['content'])[0].tone).toBe('negative')
  })

  it('관심 감성만 보면 다른 감성의 패턴은 나오지 않는다', () => {
    const item = positive([86, 82, 88, 84])
    expect(verdict(item, 'positive')).toBe('all_positive')
    expect(verdict(item, 'negative')).toBe('none')
  })
})

describe('패턴 설명의 숫자', () => {
  it("'N% 이상'은 내림하고 차이는 소수 첫째 자리까지 적는다", () => {
    // 긍정률 82.5·85·85·85% (200건 기준)
    const steady = findPatterns(model(aspect('art', [165, 170, 170, 170], [0, 0, 0, 0], 200)), ['art'])[0]
    expect(steady.description).toBe('모든 구간에서 긍정률 82% 이상 · 최대 차이 2.5%p')
    // 긍정률 70.5% → 40% : 차이 30.5%p
    const jump = findPatterns(model(aspect('content', [141, 80, 80, 80], [0, 0, 0, 0], 200)), ['content'], ['positive'])[0]
    expect(jump.description).toBe('1구간과 2구간의 긍정률이 30.5%p 차이 나요.')
  })
})

describe('구간별 차이(정렬용)', () => {
  it('판정할 수 있을 때만 최대–최소 차이를 돌려준다', () => {
    const m = model(positive([50, 58, 66, 74]), aspect('sound', [21, 18, 15, 9], [3, 2, 2, 1], [30, 25, 22, 12]))
    expect(rateSpan(m.aspects.art, 'positive')).toBe(24)
    expect(rateSpan(m.aspects.sound, 'positive')).toBeNull()
    expect(rateSpan(null, 'positive')).toBeNull()
  })
})
