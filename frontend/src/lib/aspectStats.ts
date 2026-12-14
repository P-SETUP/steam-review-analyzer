// 요소 하나의 건수로 화면에 필요한 값을 계산한다(계산 층). 화면 모양과 문구는 모른다.
// 평가 건수 = 긍정 + 보통 + 부정(기타 제외, 명세 1-5절). 판정은 반올림한 퍼센트가 아니라 건수로 한다(설계서 4-5절).

import type { AspectCounts, AspectTags } from '../api/types'
import { MIN_EVALUATED, MIN_FOR_SUMMARY, MIN_FOR_TAGS, TENTATIVE } from '../constants/thresholds'

/** 평가 건수의 단계. none: 0건(비율 없음), few: 1~9건(건수만), enough: 10건 이상(비율·막대·판정) */
export type Tier = 'none' | 'few' | 'enough'

export function tierOf(evaluatedCount: number): Tier {
  if (evaluatedCount <= 0) return 'none'
  return evaluatedCount < MIN_EVALUATED ? 'few' : 'enough'
}

/** 세 감성이 차지하는 몫(0~1). 반올림 전 값이라 셋을 더하면 1이다. 그래프의 길이에 쓴다. 평가 0건이면 null */
export function sharesOf(counts: AspectCounts): { positive: number; neutral: number; negative: number } | null {
  const n = counts.evaluated_count
  if (n <= 0) return null
  return { positive: counts.positive_count / n, neutral: counts.neutral_count / n, negative: counts.negative_count / n }
}

/** 요소별 평가의 다섯 단계 판정(임시 기준). 평가 10건 미만이면 null(판정하지 않음) */
export type VerdictKey = 'neg2' | 'neg1' | 'even' | 'pos1' | 'pos2'

export function verdictOf(counts: AspectCounts): VerdictKey | null {
  const n = counts.evaluated_count
  if (tierOf(n) !== 'enough') return null
  // (긍정 − 부정) ÷ 평가 건수를 %p로 비교한다. 나눗셈 없이 정수로 비교해 경계에서 틀리지 않게 한다
  const gap = (counts.positive_count - counts.negative_count) * 100
  const size = Math.abs(gap)
  if (size < TENTATIVE.verdict.even * n) return 'even'
  const strong = size >= TENTATIVE.verdict.strong * n
  if (gap > 0) return strong ? 'pos2' : 'pos1'
  return strong ? 'neg2' : 'neg1'
}

/**
 * 긍정과 부정의 차이(%p)를 화면에 적을 값. 소수 첫째 자리에서 버린다(10건 미만이면 null).
 * 반올림하면 9.95%p가 '10%p'로 보여 '비슷'이라는 판정과 어긋난다. 버리면 판정 경계(정수)와 늘 맞는다.
 */
export function gapPointsOf(counts: AspectCounts): number | null {
  const n = counts.evaluated_count
  if (tierOf(n) !== 'enough') return null
  return Math.floor((Math.abs(counts.positive_count - counts.negative_count) * 1000) / n) / 10
}

/**
 * 요약 자리에 무엇을 보일지. 요약은 서버가 준 값만 쓰고 FE가 만들지 않는다.
 * 기준은 요약만의 것이다(명세 v0.3.1 1-5절: 평가 3건). 비율(10건)·태그(10건)와 따로 판단한다(태그는 shownTagsOf)
 */
export type SummaryState =
  | { kind: 'none' } // 평가 0건: 요약 자리 없음
  | { kind: 'below' } // 1~2건: 요약 기준(3건) 미만. 서버가 요약을 줘도 보이지 않는다
  | { kind: 'missing' } // 3건 이상인데 서버가 요약을 주지 않음. 이유는 알 수 없으므로 리뷰가 적어서라고 하지 않는다
  | { kind: 'ready'; summary: string }

export function summaryStateOf(aspect: { overall: AspectCounts; summary: string | null }): SummaryState {
  const n = aspect.overall.evaluated_count
  if (n <= 0) return { kind: 'none' }
  if (n < MIN_FOR_SUMMARY) return { kind: 'below' }
  if (typeof aspect.summary !== 'string' || aspect.summary.trim() === '') return { kind: 'missing' }
  return { kind: 'ready', summary: aspect.summary }
}

/** 서버 태그 목록에서 화면에 쓸 글자만 남긴다. 배열이 아니면 빈 목록, 글자가 아니거나 빈 값은 뺀다. 순서와 글자는 그대로다 */
export function tagList(tags: unknown): string[] {
  return Array.isArray(tags) ? tags.filter((tag): tag is string => typeof tag === 'string' && tag.trim() !== '') : []
}

/**
 * 화면에 보일 태그. 평가 10건 이상이고(명세 v0.3.1 1-5절) 서버가 준 태그 글자가 하나라도 있을 때만 돌려준다. 아니면 null.
 * 요약이 있는지는 보지 않는다(요약과 태그는 따로 판단한다). 태그를 지어내지 않는다
 */
export function shownTagsOf(aspect: { overall: AspectCounts; tags: AspectTags | null | undefined }): AspectTags | null {
  if (aspect.overall.evaluated_count < MIN_FOR_TAGS) return null
  const positive = tagList(aspect.tags?.positive)
  const negative = tagList(aspect.tags?.negative)
  return positive.length === 0 && negative.length === 0 ? null : { positive, negative }
}

const isCount = (value: number) => Number.isInteger(value) && value >= 0

/**
 * 서버 건수가 맞는지 본다. 모두 0 이상의 정수이고 평가 건수 = 긍정 + 보통 + 부정이어야 한다(명세 1-5절 132행).
 * 맞으면 null, 틀리면 콘솔에 남길 이유. 틀린 값을 고쳐 쓰지 않는다
 */
export function countsProblem(counts: AspectCounts): string | null {
  const { positive_count: p, neutral_count: u, negative_count: g, evaluated_count: n } = counts
  if (![p, u, g, n].every(isCount)) return `건수가 0 이상의 정수가 아니에요(긍정 ${p}, 보통 ${u}, 부정 ${g}, 평가 ${n})`
  if (p + u + g !== n) return `평가 건수 ${n}이 긍정·보통·부정의 합 ${p + u + g}과 달라요`
  return null
}

/** 장점·주의 한 줄의 건수(긍정이나 부정 한쪽)가 맞는지 본다. 0 이상의 정수이고 평가 건수를 넘지 않아야 한다 */
export function sideCountProblem(count: number, evaluated: number): string | null {
  if (!isCount(count) || !isCount(evaluated)) return `건수가 0 이상의 정수가 아니에요(${count} / 평가 ${evaluated})`
  if (count > evaluated) return `건수 ${count}이 평가 건수 ${evaluated}보다 커요`
  return null
}
