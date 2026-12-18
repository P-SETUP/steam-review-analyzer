import type { ComplaintItem } from '../api/types'
import { isAspectId } from '../constants/aspects'

/**
 * 화면에 쓸 불만 순위. 서버가 준 순서와 rank를 그대로 쓰고, 다시 정렬하거나 순위를 새로 매기지 않는다.
 * 이름을 모르는 속성 ID와 같은 속성이 두 번 온 경우는 어느 값이 맞는지 알 수 없어 뺀다(skipped에 개수).
 */
export function usableComplaints(top: readonly ComplaintItem[]): { items: ComplaintItem[]; skipped: number } {
  const count = new Map<string, number>()
  for (const item of top) count.set(item.aspect_id, (count.get(item.aspect_id) ?? 0) + 1)
  const items = top.filter((item) => isAspectId(item.aspect_id) && count.get(item.aspect_id) === 1)
  return { items, skipped: top.length - items.length }
}
