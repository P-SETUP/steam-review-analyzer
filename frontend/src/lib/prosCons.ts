import type { AspectCounts } from '../api/types'
import { MIN_EVALUATED } from '../constants/thresholds'
import { countsProblem } from './aspectStats'

// 장단점 상세의 묶기와 정렬(설계서 4-8절 (다), 화면 기준 v3 716~720행). '/analysis'의 건수로 FE가 고른다.
// '10건'은 평가 건수가 아니라 그쪽(긍정 또는 부정) 건수다. 백엔드 답 전이다(정해야할것 87번).

export type ProsConsKind = 'pos' | 'neg'
export type ProsConsSort = 'rate' | 'count'

export interface ProsConsEntry<T extends string = string> {
  id: T
  counts: AspectCounts
}

export interface ProsConsGroups<T extends string = string> {
  /** 대표: 그쪽이 10건 이상이고 반대쪽보다 많다. 정렬 단추를 따른다 */
  rep: ProsConsEntry<T>[]
  /** 아래 묶음: 그쪽이 10건 이상이지만 반대쪽이 같거나 더 많다 */
  more: ProsConsEntry<T>[]
  /** 접힌 묶음: 그쪽이 10건 미만(0건 포함). 건수만 보인다 */
  few: ProsConsEntry<T>[]
  /** 건수가 맞지 않아 묶지 않은 요소(값을 고쳐 쓰지 않는다) */
  invalid: ProsConsEntry<T>[]
}

/** 그쪽 건수 */
export function sideCount(counts: AspectCounts, kind: ProsConsKind): number {
  return kind === 'pos' ? counts.positive_count : counts.negative_count
}

export function prosConsGroups<T extends string>(entries: readonly ProsConsEntry<T>[], kind: ProsConsKind, sort: ProsConsSort): ProsConsGroups<T> {
  const mine = (entry: ProsConsEntry<T>) => sideCount(entry.counts, kind)
  const other = (entry: ProsConsEntry<T>) => sideCount(entry.counts, kind === 'pos' ? 'neg' : 'pos')
  const total = (entry: ProsConsEntry<T>) => entry.counts.evaluated_count

  const valid = entries.filter((entry) => countsProblem(entry.counts) === null)
  const invalid = entries.filter((entry) => countsProblem(entry.counts) !== null)
  const rep = valid.filter((entry) => mine(entry) >= MIN_EVALUATED && mine(entry) > other(entry))
  const more = valid.filter((entry) => mine(entry) >= MIN_EVALUATED && mine(entry) <= other(entry))
  const few = valid.filter((entry) => mine(entry) < MIN_EVALUATED)

  // Array.sort는 순서를 지키므로(stable) 값이 같으면 받은 순서 그대로다
  const byCount = (a: ProsConsEntry<T>, b: ProsConsEntry<T>) => mine(b) - mine(a)
  // 비율은 나눗셈 없이 견준다(반올림 전 값). 대표 묶음은 평가 건수가 10건 이상이라 0으로 나눌 일이 없다
  const byRate = (a: ProsConsEntry<T>, b: ProsConsEntry<T>) => mine(b) * total(a) - mine(a) * total(b)
  const bySize = (a: ProsConsEntry<T>, b: ProsConsEntry<T>) => total(b) - total(a)
  rep.sort((a, b) => (sort === 'rate' ? byRate(a, b) : byCount(a, b)) || bySize(a, b))
  more.sort(byCount)
  few.sort(byCount)
  return { rep, more, few, invalid }
}
