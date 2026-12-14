import type { AspectId } from '../constants/aspects'
import type { Preferences } from './preferences'

// 선호도 조사 창에서 고르는 중인 값(초안). 적용을 누르기 전에는 확정된 선호도를 건드리지 않는다.

export type Side = 'positive' | 'negative'
export type Draft = Record<Side, AspectId[]>

export const MAX_PER_SIDE = 2

export function emptyDraft(): Draft {
  return { positive: [], negative: [] }
}

/** 확정된 선호도에서 초안을 만든다. 원본 배열을 공유하지 않는다 */
export function draftFrom(saved: Preferences | null): Draft {
  return { positive: [...(saved?.positive ?? [])], negative: [...(saved?.negative ?? [])] }
}

/** 고른 속성은 해제하고, 안 고른 속성은 뒤에 붙인다. 2개를 넘거나 다른 질문에서 고른 속성이면 그대로 둔다. */
export function toggleDraft(draft: Draft, side: Side, id: AspectId): Draft {
  const list = draft[side]
  if (list.includes(id)) return { ...draft, [side]: list.filter((x) => x !== id) }
  const other = side === 'positive' ? draft.negative : draft.positive
  // 추천 API는 같은 속성을 두 번 받지 않는다(422)
  if (list.length >= MAX_PER_SIDE || other.includes(id)) return draft
  return { ...draft, [side]: [...list, id] }
}

/** 선호 2개·비선호 2개를 모두 골랐을 때만 선호도로 바꾼다 */
export function draftToPreferences(draft: Draft): Preferences | null {
  if (draft.positive.length !== MAX_PER_SIDE || draft.negative.length !== MAX_PER_SIDE) return null
  return { positive: [draft.positive[0], draft.positive[1]], negative: [draft.negative[0], draft.negative[1]] }
}
