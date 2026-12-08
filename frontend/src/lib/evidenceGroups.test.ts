import { describe, expect, it } from 'vitest'
import type { RecommendationItem } from '../api/types'
import type { AspectId } from '../constants/aspects'
import { MIN_EVALUATED_PER_ASPECT, MIN_EVALUATED_TOTAL } from '../constants/evidencePolicy'
import { checkEvidence, groupRecommendations, pickSelected } from './evidenceGroups'
import { parsePreferences } from './preferences'

const IDS: AspectId[] = ['story', 'art', 'tech', 'price']
const check = (item: Parameters<typeof checkEvidence>[0]) => checkEvidence(item, IDS)
const group = <T extends Parameters<typeof checkEvidence>[0]>(items: readonly T[]) => groupRecommendations(items, IDS)

/** 평가 건수 4개와 서버 점수로 추천 항목을 만든다. 점수가 null이면 순위도 null이다. */
function game(appId: number, counts: number[], score: number | null, rank: number | null = score === null ? null : 1) {
  return {
    app_id: appId,
    rank,
    score,
    aspects: counts.map((n, i) => ({ aspect_id: IDS[i], positive_count: 0, neutral_count: 0, negative_count: 0, evaluated_count: n })),
  } satisfies Pick<RecommendationItem, 'app_id' | 'rank' | 'score' | 'aspects'>
}

describe('평가 근거 판정 (팀 협의 전 임시 기준)', () => {
  it('기준값은 공통 상수 10건·80건이다', () => {
    expect([MIN_EVALUATED_PER_ASPECT, MIN_EVALUATED_TOTAL]).toEqual([10, 80])
  })

  it('20·20·20·20건은 충족', () => {
    expect(check(game(1, [20, 20, 20, 20], 70))).toMatchObject({ group: 'sufficient', lowAspects: [], total: 80, totalShort: false })
  })

  it('50·10·10·10건은 충족', () => {
    expect(check(game(1, [50, 10, 10, 10], 70))).toMatchObject({ group: 'sufficient', total: 80, totalShort: false })
  })

  it('10·10·10·10건은 합산 조건 미달', () => {
    expect(check(game(1, [10, 10, 10, 10], 70))).toMatchObject({ group: 'insufficient', lowAspects: [], total: 40, totalShort: true })
  })

  it('20·20·20·19건은 합산 조건 미달', () => {
    expect(check(game(1, [20, 20, 20, 19], 70))).toMatchObject({ group: 'insufficient', lowAspects: [], total: 79, totalShort: true })
  })

  it('100·100·100·9건은 속성별 조건 미달', () => {
    expect(check(game(1, [100, 100, 100, 9], 70))).toMatchObject({ group: 'insufficient', lowAspects: ['price'], total: 309, totalShort: false })
  })

  it('두 조건을 모두 못 채우면 둘 다 알려 준다', () => {
    expect(check(game(1, [30, 9, 9, 9], 70))).toMatchObject({ group: 'insufficient', lowAspects: ['art', 'tech', 'price'], total: 57, totalShort: true })
  })

  it('한 속성이 0건이고 서버 점수가 null이면 미산정', () => {
    expect(check(game(1, [0, 200, 200, 200], null))).toMatchObject({ group: 'unscored', lowAspects: ['story'] })
  })

  it('0점은 점수가 있는 것이다. null(미산정)과 다르게 다룬다', () => {
    expect(check(game(1, [20, 20, 20, 20], 0, 3)).group).toBe('sufficient')
    expect(check(game(1, [20, 20, 20, 9], 0, 3)).group).toBe('insufficient')
    expect(check(game(1, [20, 20, 20, 20], null)).group).toBe('unscored')
  })

  it('분류는 응답에 온 네 속성의 건수만 쓴다. 긍정·부정 건수는 보지 않는다', () => {
    const item = game(1, [20, 20, 20, 20], 50)
    const zeroRate = { ...item, aspects: item.aspects.map((a) => ({ ...a, positive_count: 0, negative_count: a.evaluated_count })) }
    // rows에는 건수 원본이 들어 있어 서로 다르다. 판정 결과만 비교한다
    const verdict = ({ group, lowAspects, total, totalShort, unresolved }: ReturnType<typeof check>) => ({ group, lowAspects, total, totalShort, unresolved })
    expect(verdict(check(zeroRate))).toEqual(verdict(check(item)))
  })

  it('점수를 냈는지는 건수가 아니라 서버 응답을 따른다', () => {
    expect(check(game(1, [200, 200, 200, 200], null)).group).toBe('unscored')
    expect(check({ ...game(1, [200, 200, 200, 200], 70), rank: null }).group).toBe('unscored')
  })
})

describe('추천 목록 그룹 순서', () => {
  const ids = (items: ReturnType<typeof game>[]) => group(items).map((entry) => `${entry.item.app_id}:${entry.check.group}`)

  it('충족 → 부족 → 미산정 순서이고, 높은 점수의 부족 게임보다 낮은 점수의 충족 게임이 먼저 온다', () => {
    const items = [game(1, [40, 40, 40, 2], 90, 1), game(2, [20, 20, 20, 20], 80, 2), game(3, [0, 50, 50, 50], null)]
    expect(ids(items)).toEqual(['2:sufficient', '1:insufficient', '3:unscored'])
  })

  it('같은 그룹 안에서는 서버가 준 순서를 지킨다', () => {
    const items = [
      game(11, [30, 30, 30, 30], 90, 1),
      game(12, [9, 30, 30, 30], 85, 2),
      game(13, [30, 30, 30, 30], 80, 3),
      game(14, [10, 10, 10, 10], 75, 4),
      game(15, [30, 30, 30, 30], 70, 5),
      game(17, [0, 1, 1, 1], null),
      game(16, [0, 1, 1, 1], null),
    ]
    expect(group(items).map((entry) => entry.item.app_id)).toEqual([11, 13, 15, 12, 14, 17, 16])
  })

  it('서버의 점수와 순위는 바꾸지 않는다', () => {
    const items = [game(1, [40, 40, 40, 2], 90, 1), game(2, [20, 20, 20, 20], 80, 2)]
    const grouped = group(items)
    expect(grouped.map((entry) => [entry.item.rank, entry.item.score])).toEqual([[2, 80], [1, 90]])
    expect(grouped[0].item).toBe(items[1])
  })

  it('모든 게임이 근거 부족이어도 그대로 돌려준다', () => {
    expect(ids([game(1, [9, 9, 9, 9], 60, 1), game(2, [10, 10, 10, 10], 50, 2)])).toEqual(['1:insufficient', '2:insufficient'])
  })

  it('모든 게임이 미산정이어도 그대로 돌려준다', () => {
    expect(ids([game(5, [0, 9, 9, 9], null), game(6, [0, 0, 0, 0], null)])).toEqual(['5:unscored', '6:unscored'])
  })

  it('빈 목록은 빈 목록', () => {
    expect(group([])).toEqual([])
  })
})

describe('저장된 선호도 검사', () => {
  it('선호 2개·비선호 2개, 서로 다른 속성 4개만 받는다', () => {
    expect(parsePreferences({ positive: ['story', 'art'], negative: ['tech', 'price'] })).toEqual({ positive: ['story', 'art'], negative: ['tech', 'price'] })
  })

  it('같은 속성이 양쪽에 있거나 한쪽에 두 번 있으면 버린다', () => {
    expect(parsePreferences({ positive: ['story', 'art'], negative: ['art', 'price'] })).toBeNull()
    expect(parsePreferences({ positive: ['story', 'story'], negative: ['tech', 'price'] })).toBeNull()
  })

  it('개수가 틀리거나 없는 속성, 엉뚱한 값은 버린다', () => {
    expect(parsePreferences({ positive: ['story'], negative: ['tech', 'price'] })).toBeNull()
    expect(parsePreferences({ positive: ['story', 'fun'], negative: ['tech', 'price'] })).toBeNull()
    expect(parsePreferences({ positive: ['story', 'toString'], negative: ['tech', 'price'] })).toBeNull()
    expect(parsePreferences(null)).toBeNull()
    expect(parsePreferences('story,art')).toBeNull()
    expect(parsePreferences({ positive: 'story,art', negative: ['tech', 'price'] })).toBeNull()
  })
})

describe('선택한 속성으로 응답 집계 찾기 (방어적 개선)', () => {
  const row = (id: AspectId, positive: number, negative: number, evaluated: number) => ({
    aspect_id: id,
    positive_count: positive,
    neutral_count: evaluated - positive - negative,
    negative_count: negative,
    evaluated_count: evaluated,
  })
  const rows = [row('story', 90, 5, 100), row('art', 60, 10, 100), row('tech', 10, 70, 100), row('price', 20, 30, 100)]

  it('응답 순서가 명세와 같으면 그대로 찾는다', () => {
    expect(pickSelected(rows, IDS).map((r) => r?.aspect_id)).toEqual(IDS)
  })

  it('응답 순서가 뒤섞여도 선택한 순서대로, 같은 속성의 값을 찾는다', () => {
    const shuffled = [rows[2], rows[0], rows[3], rows[1]]
    const picked = pickSelected(shuffled, IDS)
    expect(picked.map((r) => r?.aspect_id)).toEqual(IDS)
    // 선호 1순위(story) 자리에 비선호(tech)의 값이 들어가지 않는다
    expect(picked[0]).toMatchObject({ aspect_id: 'story', positive_count: 90 })
    expect(picked[2]).toMatchObject({ aspect_id: 'tech', negative_count: 70 })
    expect(checkEvidence({ rank: 1, score: 70, aspects: shuffled }, IDS)).toMatchObject({ group: 'sufficient', total: 400, unresolved: [] })
  })

  it('선택한 속성이 응답에 없으면 그 자리는 null이고 충족으로 보지 않는다', () => {
    const missing = [rows[0], rows[1], rows[2]]
    expect(pickSelected(missing, IDS)[3]).toBeNull()
    expect(checkEvidence({ rank: 1, score: 70, aspects: missing }, IDS)).toMatchObject({ group: 'insufficient', unresolved: ['price'], total: null, totalShort: false })
  })

  it('같은 속성이 두 번 오면 어느 값도 쓰지 않는다', () => {
    const duplicated = [...rows, row('story', 1, 99, 100)]
    expect(pickSelected(duplicated, IDS)[0]).toBeNull()
    expect(checkEvidence({ rank: 1, score: 70, aspects: duplicated }, IDS)).toMatchObject({ group: 'insufficient', unresolved: ['story'], total: null, totalShort: false })
  })

  it('선택하지 않은 속성이나 모르는 속성 ID가 섞여 와도 무시한다', () => {
    const extra = [...rows, row('sound', 1, 1, 5), { ...row('story', 0, 0, 0), aspect_id: 'unknown_id' as AspectId }]
    expect(pickSelected(extra, IDS).map((r) => r?.aspect_id)).toEqual(IDS)
    expect(checkEvidence({ rank: 1, score: 70, aspects: extra }, IDS)).toMatchObject({ group: 'sufficient', total: 400 })
  })

  it('평가 0건은 확인 불가가 아니다. 합계는 0을 포함한 숫자다', () => {
    const zero = [row('story', 0, 0, 0), rows[1], rows[2], rows[3]]
    const result = checkEvidence({ rank: null, score: null, aspects: zero }, IDS)
    expect(result).toMatchObject({ group: 'unscored', total: 300, unresolved: [], lowAspects: ['story'] })
    expect(result.rows[0]).toMatchObject({ aspect_id: 'story', evaluated_count: 0 })
  })

  it('합계를 모를 때는 80건 미만이라고 하지 않는다', () => {
    const few = [row('story', 5, 0, 10)]
    expect(checkEvidence({ rank: 1, score: 70, aspects: few }, IDS)).toMatchObject({ group: 'insufficient', total: null, totalShort: false })
  })

  it('집계를 확인하지 못해도 서버의 미산정 판단은 그대로 따른다', () => {
    expect(checkEvidence({ rank: null, score: null, aspects: [rows[0]] }, IDS).group).toBe('unscored')
  })
})
