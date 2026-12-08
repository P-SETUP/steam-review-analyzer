import { describe, expect, it } from 'vitest'
import type { BeginnerAspect } from '../api/types'
import type { AspectId } from '../constants/aspects'
import { buildBeginnerSummary, josa } from './beginnerSummary'

const row = (id: AspectId, positive: number, neutral: number, negative: number): BeginnerAspect => ({
  aspect_id: id,
  positive_count: positive,
  neutral_count: neutral,
  negative_count: negative,
  evaluated_count: positive + neutral + negative,
  info_count: 0,
})

// Mock 9999003의 입문 구간 집계(mock-guide.md '입문 한줄평' 표와 같은 값)
const MOCK: BeginnerAspect[] = [
  row('control_combat', 16, 2, 2),
  row('rules', 2, 0, 1),
  row('difficulty', 3, 1, 2),
  row('balance', 1, 0, 1),
  row('content', 9, 3, 3),
  row('progression', 4, 2, 2),
  row('world', 3, 0, 1),
  row('story', 4, 3, 3),
  row('art', 16, 3, 1),
  row('sound', 0, 0, 0),
  row('tech', 6, 5, 9),
  row('ui', 10, 4, 6),
  row('multiplayer', 0, 0, 0),
  row('ops', 0, 0, 0),
  row('price', 7, 4, 1),
]
const summary = (positive: AspectId[], negative: AspectId[], aspects = MOCK) => buildBeginnerSummary(aspects, { positive, negative })
const chip = (result: ReturnType<typeof summary>, id: AspectId) => result.chips.find((c) => c.id === id)

describe('입문 한줄평 단계 (임시 기준: 10건, 긍정 70·50%, 부정 40·20%)', () => {
  it('Mock 기대 단계와 같다: 선호 높음·중간·낮음', () => {
    const result = summary(['control_combat', 'content'], ['tech', 'ui'])
    expect(chip(result, 'control_combat')).toMatchObject({ kind: 'good', label: '좋은 평 많음', percent: 80, count: 16, evaluated: 20 })
    expect(chip(result, 'content')).toMatchObject({ kind: 'mid', label: '평 엇갈림', percent: 60 })
    expect(chip(summary(['story', 'art'], ['tech', 'ui']), 'story')).toMatchObject({ kind: 'concern', label: '좋은 평 적음', percent: 40 })
  })

  it('Mock 기대 단계와 같다: 비선호 높음·중간·낮음', () => {
    const result = summary(['control_combat', 'art'], ['tech', 'ui'])
    expect(chip(result, 'tech')).toMatchObject({ kind: 'concern', label: '불만 꽤 있음', percent: 45, count: 9 })
    expect(chip(result, 'ui')).toMatchObject({ kind: 'concern', label: '불만 조금', percent: 30 })
    expect(chip(summary(['control_combat', 'art'], ['price', 'ui']), 'price')).toMatchObject({ kind: 'good', label: '불만 적음', percent: 8 })
  })

  it('경계값은 포함한다(70%는 높음, 50%는 중간, 40%는 꽤, 20%는 조금)', () => {
    const at = (positive: number, negative: number) => [row('art', positive, 100 - positive - negative, negative), row('story', 50, 50, 0), row('tech', 0, 100, 0), row('ui', 0, 100, 0)]
    expect(chip(summary(['art', 'story'], ['tech', 'ui'], at(70, 0)), 'art')?.kind).toBe('good')
    expect(chip(summary(['art', 'story'], ['tech', 'ui'], at(69, 0)), 'art')?.kind).toBe('mid')
    expect(chip(summary(['art', 'story'], ['tech', 'ui'], at(50, 0)), 'art')?.kind).toBe('mid')
    expect(chip(summary(['art', 'story'], ['tech', 'ui'], at(49, 0)), 'art')?.kind).toBe('concern')
    expect(chip(summary(['story', 'tech'], ['art', 'ui'], at(0, 40)), 'art')?.label).toBe('불만 꽤 있음')
    expect(chip(summary(['story', 'tech'], ['art', 'ui'], at(0, 39)), 'art')?.label).toBe('불만 조금')
    expect(chip(summary(['story', 'tech'], ['art', 'ui'], at(0, 20)), 'art')?.label).toBe('불만 조금')
    expect(chip(summary(['story', 'tech'], ['art', 'ui'], at(0, 19)), 'art')?.label).toBe('불만 적음')
  })

  it('경계 직전·경계·직후: 긍정 49·50·51%, 69·70·71% / 부정 19·20·21%, 39·40·41%', () => {
    const at = (positive: number, negative: number) => [row('art', positive, 100 - positive - negative, negative), row('story', 50, 50, 0), row('tech', 0, 100, 0), row('ui', 0, 100, 0)]
    const liked = (percent: number) => chip(summary(['art', 'story'], ['tech', 'ui'], at(percent, 0)), 'art')?.kind
    const avoided = (percent: number) => chip(summary(['story', 'tech'], ['art', 'ui'], at(0, percent)), 'art')?.label
    expect([49, 50, 51].map(liked)).toEqual(['concern', 'mid', 'mid'])
    expect([69, 70, 71].map(liked)).toEqual(['mid', 'good', 'good'])
    expect([19, 20, 21].map(avoided)).toEqual(['불만 적음', '불만 조금', '불만 조금'])
    expect([39, 40, 41].map(avoided)).toEqual(['불만 조금', '불만 꽤 있음', '불만 꽤 있음'])
  })

  it('최소 평가 건수 0·1·9·10·11건: 0건은 평가 없음, 1·9건은 보류, 10건부터 판단한다', () => {
    const withCount = (count: number) => summary(['art', 'story'], ['tech', 'ui'], [row('art', count, 0, 0), row('story', 50, 50, 0), row('tech', 0, 100, 0), row('ui', 0, 100, 0)])
    const state = (count: number) => {
      const result = withCount(count)
      return result.none.includes('그래픽') ? 'none' : result.held.includes('그래픽') ? 'held' : chip(result, 'art') ? 'judged' : 'missing'
    }
    expect([0, 1, 9, 10, 11].map(state)).toEqual(['none', 'held', 'held', 'judged', 'judged'])
  })

  it('반올림한 비율이 아니라 건수로 경계를 비교한다(69.6%는 70%가 아니다)', () => {
    const aspects = [row('art', 16, 7, 0), row('story', 5, 5, 0), row('tech', 0, 10, 0), row('ui', 0, 10, 0)] // 16/23 = 69.6%
    expect(chip(summary(['art', 'story'], ['tech', 'ui'], aspects), 'art')).toMatchObject({ kind: 'mid', percent: 70 })
  })
})

describe('평가 0건·소표본·확인 불가 구분', () => {
  it('10건 미만은 보류, 0건은 평가 없음으로 따로 모은다', () => {
    const result = summary(['difficulty', 'progression'], ['sound', 'ops'])
    expect(result.held).toEqual(['난이도', '성장 속도'])
    expect(result.none).toEqual(['사운드', '운영'])
    expect(result.unresolved).toEqual([])
    expect(result.chips).toEqual([])
    expect(result.line).toBe('선택한 항목의 입문 리뷰가 적어 아직 판단하기 어려워요.')
  })

  it('정확히 10건이면 판단한다', () => {
    expect(chip(summary(['story', 'art'], ['tech', 'ui']), 'story')?.evaluated).toBe(10)
  })

  it('응답에 없거나 두 번 온 속성은 확인 불가이며 0건으로 다루지 않는다', () => {
    const missing = MOCK.filter((a) => a.aspect_id !== 'art')
    const duplicated = [...MOCK, row('tech', 0, 0, 20)]
    expect(summary(['control_combat', 'art'], ['tech', 'ui'], missing)).toMatchObject({ unresolved: ['그래픽'], none: [], held: [] })
    const result = summary(['control_combat', 'art'], ['tech', 'ui'], duplicated)
    expect(result.unresolved).toEqual(['최적화'])
    expect(chip(result, 'tech')).toBeUndefined()
  })

  it('네 속성 모두 확인하지 못하면 리뷰가 적다고 하지 않는다', () => {
    expect(summary(['control_combat', 'art'], ['tech', 'ui'], []).line).toBe('선택한 항목의 입문 평가 정보를 확인하지 못했어요.')
  })

  it('응답 순서가 달라도 결과가 같다', () => {
    expect(summary(['control_combat', 'art'], ['tech', 'ui'], [...MOCK].reverse())).toEqual(summary(['control_combat', 'art'], ['tech', 'ui']))
  })
})

describe('한줄평 문장', () => {
  it('좋은 점과 걱정이 함께 있으면 "~지만"으로 잇는다(걱정은 무게가 큰 것)', () => {
    expect(summary(['control_combat', 'art'], ['tech', 'ui']).line).toBe('조작·전투는 좋다는 평이 많지만, 최적화 불만이 꽤 있어요.')
  })

  it('좋은 점만 둘이면 "~고, ~도"로 잇는다', () => {
    expect(summary(['control_combat', 'art'], ['price', 'sound']).line).toBe('조작·전투는 좋다는 평이 많고, 그래픽도 좋다는 평이 많아요.')
  })

  it('좋은 점 하나뿐이면 한 문장이다', () => {
    expect(summary(['art', 'difficulty'], ['sound', 'ops']).line).toBe('그래픽은 좋다는 평이 많아요.')
  })

  it('걱정만 둘이면 무게가 큰 것부터 쓴다', () => {
    expect(summary(['story', 'difficulty'], ['ui', 'sound']).line).toBe('스토리는 좋다는 평이 많지 않고, 편의 기능도 불만이 조금 있어요.')
  })

  it('모두 중간이면 엇갈린다고 쓴다', () => {
    expect(summary(['content', 'difficulty'], ['sound', 'ops']).line).toBe('선택한 항목들은 평이 엇갈려요.')
  })

  it('받침에 맞는 조사를 붙인다', () => {
    expect(josa('그래픽', '은', '는')).toBe('그래픽은')
    expect(josa('스토리', '은', '는')).toBe('스토리는')
    expect(josa('UI', '은', '는')).toBe('UI는')
  })
})
