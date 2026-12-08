import { describe, expect, it } from 'vitest'
import type { ComplaintItem } from '../api/types'
import type { AspectId } from '../constants/aspects'
import { usableComplaints } from './complaints'

const item = (rank: number, id: string, negative: number, evaluated: number): ComplaintItem => ({
  rank,
  aspect_id: id as AspectId,
  negative_count: negative,
  evaluated_count: evaluated,
  topics: null,
})

describe('주요 불만 순위 목록', () => {
  // Mock 9999003의 응답. 3위가 2위보다 평가 건수가 많고 4·5위가 부정 건수는 더 많다(부정률 순이기 때문)
  const top = [item(1, 'tech', 123, 200), item(2, 'ops', 16, 40), item(3, 'balance', 16, 48), item(4, 'ui', 48, 160), item(5, 'content', 51, 200)]

  it('서버가 준 순서와 순위를 그대로 쓴다(건수로 다시 정렬하지 않는다)', () => {
    const { items, skipped } = usableComplaints(top)
    expect(items).toEqual(top)
    expect(skipped).toBe(0)
  })

  it('순위 번호가 띄엄띄엄 와도 새로 매기지 않는다', () => {
    const sparse = [item(2, 'tech', 1, 10), item(5, 'ui', 1, 20)]
    expect(usableComplaints(sparse).items.map((i) => i.rank)).toEqual([2, 5])
  })

  it('빈 목록은 그대로 빈 목록이다', () => {
    expect(usableComplaints([])).toEqual({ items: [], skipped: 0 })
  })

  it('모르는 속성 ID는 빼고 개수를 알린다', () => {
    const result = usableComplaints([...top, item(6, 'mystery', 1, 10), item(7, 'other', 1, 10)])
    expect(result.items).toEqual(top)
    expect(result.skipped).toBe(2)
  })

  it('같은 속성이 두 번 오면 둘 다 뺀다', () => {
    const result = usableComplaints([item(1, 'tech', 123, 200), item(2, 'tech', 1, 200), item(3, 'ui', 48, 160)])
    expect(result.items.map((i) => i.aspect_id)).toEqual(['ui'])
    expect(result.skipped).toBe(2)
  })

  it('부정 0건인 항목도 서버가 보냈으면 그대로 둔다', () => {
    expect(usableComplaints([item(1, 'art', 0, 30)]).items).toHaveLength(1)
  })
})
