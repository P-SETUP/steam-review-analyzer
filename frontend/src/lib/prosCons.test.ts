import { describe, expect, it } from 'vitest'
import type { AspectCounts } from '../api/types'
import { prosConsGroups, type ProsConsEntry } from './prosCons'

// 장단점 상세의 묶기(설계서 4-8절 (다), v3 716~720행). '/analysis'의 건수로 FE가 고른다.
// 대표 = 그쪽 평가가 10건 이상이고 반대쪽보다 많은 요소. '10건'은 그쪽 건수다(백엔드 답 전, 정해야할것 87번).

function entry(id: string, positive: number, neutral: number, negative: number): ProsConsEntry {
  const counts: AspectCounts = { positive_count: positive, neutral_count: neutral, negative_count: negative, evaluated_count: positive + neutral + negative, info_count: 0 }
  return { id, counts }
}
const ids = (list: ProsConsEntry[]) => list.map((item) => item.id)

describe('세 묶음', () => {
  it('그쪽 9건은 접힌 묶음, 10건이고 반대쪽보다 많으면 대표', () => {
    const groups = prosConsGroups([entry('nine', 9, 0, 0), entry('ten', 10, 0, 0)], 'pos', 'rate')
    expect(ids(groups.rep)).toEqual(['ten'])
    expect(ids(groups.more)).toEqual([])
    expect(ids(groups.few)).toEqual(['nine'])
  })

  it('10건은 평가 건수가 아니라 그쪽 건수다', () => {
    // 평가 40건이어도 긍정이 9건이면 긍정 쪽에서는 접힌 묶음
    const groups = prosConsGroups([entry('a', 9, 20, 11)], 'pos', 'rate')
    expect(ids(groups.few)).toEqual(['a'])
    expect(ids(prosConsGroups([entry('a', 9, 20, 11)], 'neg', 'rate').rep)).toEqual(['a'])
  })

  it('양쪽이 같으면 두 쪽 모두 아래 묶음', () => {
    const list = [entry('same', 13, 0, 13)]
    expect(ids(prosConsGroups(list, 'pos', 'rate').more)).toEqual(['same'])
    expect(ids(prosConsGroups(list, 'neg', 'rate').more)).toEqual(['same'])
    expect(ids(prosConsGroups(list, 'pos', 'rate').rep)).toEqual([])
  })

  it('그쪽이 10건 이상이어도 반대쪽이 더 많으면 아래 묶음', () => {
    const list = [entry('combat', 45, 3, 65)]
    expect(ids(prosConsGroups(list, 'pos', 'rate').more)).toEqual(['combat'])
    expect(ids(prosConsGroups(list, 'neg', 'rate').rep)).toEqual(['combat'])
  })

  it('평가 0건은 두 쪽 모두 접힌 묶음(0건)', () => {
    const list = [entry('none', 0, 0, 0)]
    expect(ids(prosConsGroups(list, 'pos', 'rate').few)).toEqual(['none'])
    expect(ids(prosConsGroups(list, 'neg', 'rate').few)).toEqual(['none'])
  })

  it('요소 수에 제한이 없다. 모든 요소가 세 묶음 중 한 곳에만 들어간다', () => {
    const list = Array.from({ length: 15 }, (_, i) => entry(`a${i}`, i * 3, 2, 30 - i * 2))
    const groups = prosConsGroups(list, 'pos', 'rate')
    expect([...ids(groups.rep), ...ids(groups.more), ...ids(groups.few)].sort()).toEqual(ids(list).sort())
  })
})

describe('정렬', () => {
  const list = [entry('small', 18, 0, 2), entry('big', 80, 40, 20), entry('mid', 30, 5, 5)] // 긍정률 90%, 57%, 75%

  it('비율 순(기본): 그쪽 비율이 높은 것부터. 반올림 전 값으로 견준다', () => {
    expect(ids(prosConsGroups(list, 'pos', 'rate').rep)).toEqual(['small', 'mid', 'big'])
    // 화면에는 둘 다 67%로 보이지만 2/3(66.67%)가 133/200(66.5%)보다 크다
    expect(ids(prosConsGroups([entry('x', 133, 0, 67), entry('y', 20, 0, 10)], 'pos', 'rate').rep)).toEqual(['y', 'x'])
  })

  it('건수 순: 그쪽 건수가 많은 것부터', () => {
    expect(ids(prosConsGroups(list, 'pos', 'count').rep)).toEqual(['big', 'mid', 'small'])
  })

  it('값이 같으면 평가 건수가 많은 것이 앞, 그것도 같으면 받은 순서 그대로', () => {
    expect(ids(prosConsGroups([entry('a', 10, 0, 0), entry('b', 20, 0, 0), entry('c', 20, 0, 0)], 'pos', 'rate').rep)).toEqual(['b', 'c', 'a'])
    expect(ids(prosConsGroups([entry('a', 20, 0, 5), entry('b', 20, 10, 5)], 'pos', 'count').rep)).toEqual(['b', 'a'])
  })

  it('아래 묶음과 접힌 묶음은 정렬 단추와 상관없이 그쪽 건수가 많은 것부터', () => {
    const lower = [entry('m1', 12, 0, 30), entry('m2', 25, 0, 26), entry('f1', 3, 0, 0), entry('f2', 9, 0, 40)]
    for (const sort of ['rate', 'count'] as const) {
      const groups = prosConsGroups(lower, 'pos', sort)
      expect(ids(groups.more)).toEqual(['m2', 'm1'])
      expect(ids(groups.few)).toEqual(['f2', 'f1'])
    }
  })

  it('받은 배열을 바꾸지 않는다', () => {
    const before = ids(list)
    prosConsGroups(list, 'pos', 'count')
    expect(ids(list)).toEqual(before)
  })
})

describe('건수가 맞지 않는 요소', () => {
  it('묶음에 넣지 않고 따로 돌려준다(값을 고쳐 쓰지 않는다)', () => {
    const broken = entry('broken', 30, 0, 5)
    broken.counts.evaluated_count = 20
    const groups = prosConsGroups([broken, entry('ok', 30, 0, 5)], 'pos', 'rate')
    expect(ids(groups.rep)).toEqual(['ok'])
    expect(ids(groups.invalid)).toEqual(['broken'])
  })
})
