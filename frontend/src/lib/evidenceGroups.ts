import type { RecommendationAspect, RecommendationItem } from '../api/types'
import type { AspectId } from '../constants/aspects'
import { MIN_EVALUATED_PER_ASPECT, MIN_EVALUATED_TOTAL } from '../constants/evidencePolicy'

// 추천 목록의 표시 그룹(팀 협의 전 임시 추천 정책). 서버의 score·rank는 건드리지 않고 보여 주는 묶음만 나눈다.
// 백엔드가 순위 정책을 정하면 groupRecommendations를 쓰는 곳(추천 화면·홈 배지)에서 걷어 내면 된다.

export type EvidenceGroup = 'sufficient' | 'insufficient' | 'unscored'

export const EVIDENCE_GROUP_ORDER: EvidenceGroup[] = ['sufficient', 'insufficient', 'unscored']

export interface EvidenceCheck {
  group: EvidenceGroup
  /** 평가 건수가 속성별 최소 건수보다 적은 속성(0건 포함) */
  lowAspects: AspectId[]
  /** 선택한 네 속성의 evaluated_count 합계. 고유 리뷰 수가 아니다. 집계를 확인하지 못한 속성이 하나라도 있으면 null(확인 불가) */
  total: number | null
  /** 합계가 최소 합계보다 적은지. 합계를 모르면 false(적다고 단정하지 않는다) */
  totalShort: boolean
  /** 선택한 순서(선호1, 선호2, 비선호1, 비선호2)대로 찾은 집계. 응답에서 확인하지 못한 속성은 null */
  rows: (RecommendationAspect | null)[]
  /** 응답에 없거나 두 번 이상 들어 있어 집계를 확인하지 못한 선택 속성 */
  unresolved: AspectId[]
}

type Scored = Pick<RecommendationItem, 'rank' | 'score' | 'aspects'>

/**
 * 응답의 aspects를 순서가 아니라 aspect_id로 찾아, 선택한 순서대로 늘어놓는다.
 * 명세 3-1은 응답 순서를 선호1·선호2·비선호1·비선호2로 적고 있지만, 순서가 달라져도 긍정률과 부정률이 뒤바뀌지 않게 한다.
 * 없는 속성과 중복된 속성은 어느 값이 맞는지 알 수 없으므로 null로 둔다. 선택하지 않은 속성은 무시한다.
 */
export function pickSelected<T extends { aspect_id: AspectId }>(aspects: readonly T[], selected: readonly AspectId[]): (T | null)[] {
  return selected.map((id) => {
    const matches = aspects.filter((aspect) => aspect.aspect_id === id)
    return matches.length === 1 ? matches[0] : null
  })
}

export function checkEvidence(item: Scored, selected: readonly AspectId[]): EvidenceCheck {
  const rows: (RecommendationAspect | null)[] = pickSelected(item.aspects, selected)
  const unresolved = selected.filter((_, index) => rows[index] === null)
  const found = rows.filter((row) => row !== null)
  const lowAspects = found.filter((a) => a.evaluated_count < MIN_EVALUATED_PER_ASPECT).map((a) => a.aspect_id)
  // 일부 속성만 더한 값을 네 속성 합계처럼 보이지 않게 한다. 평가 0건은 집계가 있는 것이므로 0으로 더한다
  const total = unresolved.length > 0 ? null : found.reduce((sum, a) => sum + a.evaluated_count, 0)
  const totalShort = total !== null && total < MIN_EVALUATED_TOTAL
  // 점수를 냈는지는 서버 응답을 그대로 따른다. 집계를 확인하지 못한 속성이 있으면 충족으로 보지 않는다
  const group: EvidenceGroup =
    item.rank === null || item.score === null
      ? 'unscored'
      : unresolved.length === 0 && lowAspects.length === 0 && !totalShort
        ? 'sufficient'
        : 'insufficient'
  return { group, lowAspects, total, totalShort, rows, unresolved }
}

export interface GroupedItem<T> {
  item: T
  check: EvidenceCheck
}

/** 충족 → 부족 → 미산정 순서로 다시 늘어놓는다. 같은 그룹 안에서는 받은 순서(서버 순서)를 지킨다. */
export function groupRecommendations<T extends Scored>(items: readonly T[], selected: readonly AspectId[]): GroupedItem<T>[] {
  const checked = items.map((item) => ({ item, check: checkEvidence(item, selected) }))
  return EVIDENCE_GROUP_ORDER.flatMap((group) => checked.filter((entry) => entry.check.group === group))
}
