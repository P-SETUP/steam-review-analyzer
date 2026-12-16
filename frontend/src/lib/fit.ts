import type { AspectCounts } from '../api/types'
import { FIT_RULE, TENTATIVE } from '../constants/thresholds'
import { countsProblem, tierOf } from './aspectStats'

/** 화면에 쓸 수 있는 건수인지. 건수 묶음이 없거나 합이 맞지 않으면 null(값을 지어내거나 고쳐 쓰지 않는다) */
export function usableCounts(counts: AspectCounts | null | undefined): AspectCounts | null {
  if (typeof counts !== 'object' || counts === null) return null
  return countsProblem(counts) === null ? counts : null
}

// 게임 요약 '내 기준으로 본 평가'의 판정(설계서 4-8절 (사)). FE 담당자가 정한 FE 표시 기준이고 팀이 합의한 분석 정책이 아니다.
// 평가 건수 = 긍정 + 보통 + 부정(기타 제외). 반올림한 퍼센트가 아니라 건수로, 나눗셈 없이 정수로 견준다.

/** 좋았으면 하는 요소: none 평가 없음 / few 1~9건 / great 기대해도 좋아요 / good 좋다는 평가가 더 많아요 / mixed 평가가 갈려요 / bad 아쉽다는 평가가 더 많아요 */
export type WantVerdict = 'none' | 'few' | 'great' | 'good' | 'mixed' | 'bad'

export function wantVerdictOf(counts: AspectCounts): WantVerdict {
  const n = counts.evaluated_count
  const tier = tierOf(n)
  if (tier !== 'enough') return tier
  const gap = (counts.positive_count - counts.negative_count) * 100 // ÷ n 하면 %p
  if (gap >= FIT_RULE.wantGreat * n) return 'great'
  if (gap >= FIT_RULE.wantGood * n) return 'good'
  if (gap <= FIT_RULE.wantBad * n) return 'bad'
  return 'mixed'
}

/** 걱정하는 요소(부정률): none / few / safe 크게 걱정하지 않아도 돼요 / some 일부 아쉽다는 평가가 있어요 / bad 걱정한 대로 불만이 많아요 */
export type WorryVerdict = 'none' | 'few' | 'safe' | 'some' | 'bad'

export function worryVerdictOf(counts: AspectCounts): WorryVerdict {
  const n = counts.evaluated_count
  const tier = tierOf(n)
  if (tier !== 'enough') return tier
  const negative = counts.negative_count * 100
  if (negative <= FIT_RULE.worrySafeMax * n) return 'safe'
  if (negative >= FIT_RULE.worryBadMin * n) return 'bad'
  return 'some'
}

export const WANT_TEXT: Record<WantVerdict, string> = {
  none: '평가 없음',
  few: '아직 리뷰가 적어요',
  great: '기대해도 좋아요',
  good: '좋다는 평가가 더 많아요',
  mixed: '평가가 갈려요',
  bad: '아쉽다는 평가가 더 많아요',
}

export const WORRY_TEXT: Record<WorryVerdict, string> = {
  none: '평가 없음',
  few: '아직 리뷰가 적어요',
  safe: '크게 걱정하지 않아도 돼요',
  some: '일부 아쉽다는 평가가 있어요',
  bad: '걱정한 대로 불만이 많아요',
}

export type Side = 'positive' | 'negative'
export type Section = 'want' | 'worry'

/**
 * 원 그래프와 선호 문단이 보여 주는 쪽.
 * 선호 요소: 긍정과 부정 중 많은 쪽, 같으면 긍정(임시 기준, v3 517행).
 * 걱정 요소: 늘 부정(FE 담당자 결정 2026-12-13, 108번. 판정 기준이 부정 비율이라 그래프도 맞춘다).
 * 이전 결정: 걱정 요소도 많은 쪽, 같으면 부정(v3 517행)
 */
export function shownSide(counts: AspectCounts, section: Section): Side {
  if (section === 'worry') return 'negative'
  return counts.positive_count >= counts.negative_count ? 'positive' : 'negative'
}

/**
 * 선호 요소에서 긍정과 부정이 같은 경우(FE 담당자 결정 2026-12-13, 107번). 평가 10건 이상일 때만 본다.
 * tie: 같고 0건이 아님(양쪽을 함께 적는다) / allNeutral: 둘 다 0건(모두 보통) / null: 같지 않거나 10건 미만
 * 판정 기준(FIT_RULE)은 바꾸지 않는다. 두 경우 모두 판정은 '평가가 갈려요'이고 문구만 따로 둔다.
 */
export function wantTieOf(counts: AspectCounts): 'tie' | 'allNeutral' | null {
  if (tierOf(counts.evaluated_count) !== 'enough' || counts.positive_count !== counts.negative_count) return null
  return counts.positive_count === 0 ? 'allNeutral' : 'tie'
}

/** 평가가 모두 보통일 때 '평가가 갈려요' 대신 쓰는 말 */
export const ALL_NEUTRAL_TEXT = '평가가 모두 보통이에요'

/**
 * '내가 고른 것 중 가장 좋은·아쉬운 평가' 배지를 붙일 요소(임시 기준, v3 508~514행).
 * 평가 10건 이상인 내 요소가 2개 이상일 때만. 값이 같으면 앞에 있는(먼저 고른) 요소.
 */
export function mineBadges<T extends string>(mine: { id: T; counts: AspectCounts }[]): { best: T | null; worst: T | null } {
  const enough = mine.filter((item) => tierOf(item.counts.evaluated_count) === 'enough')
  if (enough.length < 2) return { best: null, worst: null }
  // 두 요소의 (긍정 − 부정) ÷ 평가 건수를 나눗셈 없이 견준다
  const diff = (c: AspectCounts) => c.positive_count - c.negative_count
  const above = (a: AspectCounts, b: AspectCounts) => diff(a) * b.evaluated_count > diff(b) * a.evaluated_count
  let best = enough[0]
  let worst = enough[0]
  for (const item of enough.slice(1)) {
    if (above(item.counts, best.counts)) best = item
    if (above(worst.counts, item.counts)) worst = item
  }
  const limit = TENTATIVE.badgeGap
  return {
    best: diff(best.counts) * 100 >= limit * best.counts.evaluated_count ? best.id : null,
    worst: diff(worst.counts) * 100 <= -limit * worst.counts.evaluated_count ? worst.id : null,
  }
}
