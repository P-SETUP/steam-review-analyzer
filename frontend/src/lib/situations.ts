// 상황별 리뷰의 계산(명세 3-5절, 설계서 4-6절 ⑤).
// 서버 값(묶음 순서, 리뷰 순서, review_count, top_aspects, threshold_minutes, years_used, is_short)은 그대로 쓴다.
// 이 리뷰들로 비율이나 긍정·부정 건수를 만들지 않는다(명세 611행: 조건으로 골라낸 리뷰라 어떤 통계에도 쓰지 않는다).

import type { Evidence, ReferenceUpdate, SituationGroup, SituationId, SituationReview } from '../api/types'
import { ASPECTS, isAspectId, type AspectId } from '../constants/aspects'
import { checkEvidence, type MarkTone } from './evidence'
import { UNKNOWN_TIME, formatCount, formatDate } from './format'

/** 처음에 보이는 리뷰 수와 더 보기마다 늘리는 수(v3 603·631행, 화면 동작) */
export const SITUATION_FIRST = 2
export const SITUATION_STEP = 3

/** 묶음 이름(v3의 이름. 업데이트 이후 묶음은 v3 783행) */
export const SITUATION_TITLE: Record<SituationId, string> = {
  beginner: '처음 시작한 사람의 리뷰',
  top_playtime: '가장 오래 플레이한 사람의 리뷰',
  refunded: '환불한 사람의 리뷰',
  after_update: '업데이트 이후에 쓴 리뷰',
}

export function isSituationId(value: unknown): value is SituationId {
  return typeof value === 'string' && Object.hasOwn(SITUATION_TITLE, value)
}

/** 서버 순서를 그대로 두고, 모르는 묶음과 같은 묶음의 두 번째부터는 뺀다(콘솔에 남긴다) */
export function knownGroups(groups: readonly SituationGroup[]): SituationGroup[] {
  const seen = new Set<SituationId>()
  const result: SituationGroup[] = []
  for (const group of groups) {
    if (!isSituationId(group.situation_id)) {
      console.warn(`[상황별 리뷰] 모르는 묶음이라 뺐어요: ${String(group.situation_id)}`)
      continue
    }
    if (seen.has(group.situation_id)) {
      console.warn(`[상황별 리뷰] 같은 묶음이 두 번 와서 첫 번째만 써요: ${group.situation_id}`)
      continue
    }
    seen.add(group.situation_id)
    result.push(withoutRepeatedReviews(group))
  }
  return result
}

/** 한 묶음 안에서 같은 리뷰 번호가 다시 오면 첫 번째만 쓴다(명세가 겹치지 않는다고 적지 않음). 겹치지 않으면 받은 묶음 그대로 */
function withoutRepeatedReviews(group: SituationGroup): SituationGroup {
  const ids = new Set<string>()
  const reviews = group.reviews.filter((review) => {
    if (!ids.has(review.review_id)) {
      ids.add(review.review_id)
      return true
    }
    console.warn(`[상황별 리뷰] 같은 리뷰가 두 번 와서 첫 번째만 써요: ${group.situation_id} ${review.review_id}`)
    return false
  })
  return reviews.length === group.reviews.length ? group : { ...group, reviews }
}

/** 기준 시간(분) → '188시간', '59분'. '이상'이라 시간은 내림한다(올리면 기준보다 큰 값이 된다) */
function thresholdText(minutes: number): string {
  if (minutes < 60) return `${minutes.toLocaleString('ko-KR')}분`
  return `${Math.floor(minutes / 60).toLocaleString('ko-KR')}시간`
}

/** 읽을 수 있는 날짜면 '2025.04.01', 아니면 null(날짜를 지어내지 않는다) */
function dateOrNull(iso: string | null): string | null {
  if (!iso) return null
  const text = formatDate(iso)
  return text === UNKNOWN_TIME ? null : text
}

// 2026-12-14 FE 담당자 요청(중복 설명 줄이기): 묶음 설명 문장과 '건수 · 기간' 줄을 나눴다.
// 분류 조건은 제목 옆 괄호(groupCondition), 제목 아래는 "리뷰 N건"만, 고른 기간·정렬은 요소 단추 아래 한 줄(groupRangeLine).

/**
 * 제목 옆 괄호에 적는 분류 조건(괄호 없이 돌려준다). 적을 것이 없으면 null(괄호를 두지 않는다).
 * '가장 오래 플레이한 사람'은 서버 기준 시간 이상이다. v3의 "가장 긴 순서로 골랐어요"는 틀리다(명세 597·609행, 설계서 433행).
 * 업데이트 이후 묶음은 날짜를 모르면 제목과 같은 말이 되므로 null.
 */
export function groupCondition(group: SituationGroup, update: ReferenceUpdate | null): string | null {
  switch (group.situation_id) {
    case 'beginner':
      return '작성 당시 플레이 2시간 미만'
    case 'top_playtime':
      return group.threshold_minutes !== null && Number.isFinite(group.threshold_minutes) && group.threshold_minutes > 0
        ? `작성 당시 플레이 ${thresholdText(group.threshold_minutes)} 이상`
        : '작성 당시 플레이타임 상위 1%'
    case 'refunded':
      return 'Steam 환불 표시'
    case 'after_update': {
      const date = dateOrNull(update?.date ?? null)
      return date ? `${date} 업데이트 이후` : null
    }
  }
}

/**
 * 고른 기간과 정렬. 앞의 세 묶음은 조건에 맞는 리뷰를 최근 years_used년에서 무작위로 골라 최신순으로 정렬한 것이다(명세 602~609행.
 * 묶음마다 years_used가 달라 '1년'으로 고정하지 않고, "최신 리뷰"처럼 읽히지 않게 '골라'를 적는다).
 * 업데이트 이후 묶음은 이후 리뷰 전체(after_count) 가운데 최신 리뷰를 최신순으로 담는다(명세 616~618행).
 */
export function groupRangeLine(group: SituationGroup, update: ReferenceUpdate | null): string {
  if (group.situation_id === 'after_update') {
    return update?.after_count != null ? `업데이트 이후 리뷰 ${formatCount(update.after_count)} 중 최신순으로 표시해요.` : '업데이트 이후 리뷰를 최신순으로 표시해요.'
  }
  const years = group.years_used
  return Number.isInteger(years) && years > 0 ? `최근 ${years}년간의 리뷰에서 골라 최신순으로 표시해요.` : '조건에 맞는 리뷰를 골라 최신순으로 표시해요.'
}

const AFTER_TITLE = "'업데이트 이후에 쓴 리뷰'"

/**
 * '업데이트 이후에 쓴 리뷰' 묶음이 없을 때 묶음 버튼 줄 아래에 적는 안내(2026-12-13 FE 담당자 결정, A안). 안내가 없으면 null.
 * - 묶음은 서버가 준 groups를 그대로 따른다. 묶음이 있으면 숨김 사유가 같이 와도 안내하지 않고 콘솔에만 남긴다.
 * - before_sample_period·too_few_after의 앞 문장은 명세 3-2절 '안내 문구 예'(api-spec.md 401~405행) 그대로. 날짜·건수는 서버 값이고 모르면 뺀다.
 * - 기준 업데이트 정보가 없거나(null) 보이기로 했는데(display true) 묶음만 없거나, 숨김 사유가 없거나 모르는 값이면 이유를 알 수 없어 안내하지 않는다(콘솔에만 남긴다).
 * yearsUsed: 게임 정보(/games)의 stats_sample.years_used
 */
export function hiddenUpdateNote(update: ReferenceUpdate | null, groups: readonly SituationGroup[], yearsUsed: number | null): string | null {
  const hasGroup = groups.some((group) => group.situation_id === 'after_update')
  if (hasGroup) {
    if (update && (update.display === false || update.hidden_reason != null)) {
      console.warn(`[상황별 리뷰] 업데이트 이후 묶음이 왔는데 기준 업데이트는 display ${String(update.display)}, hidden_reason ${String(update.hidden_reason)}이에요. 묶음을 그대로 보여요`)
    }
    return null
  }
  if (update === null) return null
  if (update.display !== false) {
    console.warn('[상황별 리뷰] 기준 업데이트를 보이기로 했는데(display true) 업데이트 이후 묶음이 응답에 없어요')
    return null
  }
  const date = dateOrNull(update.date)
  switch (update.hidden_reason) {
    case 'no_major_update':
      return `이 게임은 주요 업데이트로 분류된 공지가 없어서 ${AFTER_TITLE} 묶음이 없어요.`
    case 'before_sample_period': {
      const period = Number.isInteger(yearsUsed) && (yearsUsed as number) > 0 ? `리뷰를 모은 기간(최근 ${yearsUsed}년)` : '리뷰를 모은 기간'
      return `${period}에는 주요 업데이트가 없었어요${date ? ` · 마지막 주요 업데이트 ${date}` : ''}`
    }
    case 'too_few_after': {
      const count = typeof update.after_count === 'number' && Number.isFinite(update.after_count) ? update.after_count : null
      if (count === null) return '업데이트 이후 리뷰가 아직 적어요'
      return `업데이트 이후 리뷰가 아직 적어요 · ${date ? `${date} ` : ''}업데이트 이후 리뷰 ${formatCount(count)}`
    }
    default:
      // 사유가 없거나 모르는 값이면 사용자 화면에는 안내 문장도 그 자리도 두지 않고 개발용 콘솔에만 남긴다(2026-12-13 FE 담당자 결정)
      console.warn(`[상황별 리뷰] 업데이트 이후 묶음을 숨긴 이유가 ${update.hidden_reason == null ? '없어요' : `화면이 모르는 값이에요: ${String(update.hidden_reason)}`}. 화면에는 안내하지 않아요`)
      return null
  }
}

/** 끝까지 넓혀도 모자란 묶음(is_short). 0건이면 빈 묶음 안내가 따로 나와서 적지 않는다 */
export function shortNote(group: SituationGroup): string | null {
  return group.is_short && group.review_count > 0 ? `조건에 맞는 리뷰가 ${formatCount(group.review_count)}뿐이에요.` : null
}

/** 많이 말한 요소. 서버 순서와 건수 그대로, 모르는 요소만 뺀다 */
export function topAspectsOf(group: SituationGroup): { aspect_id: AspectId; review_count: number }[] {
  return group.top_aspects.filter((item) => isAspectId(item.aspect_id))
}

/** 환불 배지: 환불한 리뷰이고, 지금 보는 묶음이 환불 묶음이 아닐 때(명세 608행) */
export function showRefundBadge(review: SituationReview, situation: SituationId): boolean {
  return review.refunded === true && situation !== 'refunded'
}

export interface ToneLabel {
  evidence: SituationReview['aspects'][number]['evidence'][number]
  tone: MarkTone
  key: AspectId
}

// 기타(info)는 보통과 같은 색(설계서 4-8절 (마))
const TONE_OF: Record<string, MarkTone> = { positive: 'positive', negative: 'negative', neutral: 'neutral', info: 'neutral' }

/** 리뷰의 요소 라벨을 칠할 구절로 바꾼다. 모르는 감성이나 요소는 칠하지 않는다(색을 지어내지 않는다) */
export function labelsOf(review: SituationReview): ToneLabel[] {
  const labels: ToneLabel[] = []
  for (const label of review.aspects) {
    const tone = Object.hasOwn(TONE_OF, label.sentiment) ? TONE_OF[label.sentiment] : undefined
    if (!tone || !isAspectId(label.aspect_id)) continue
    for (const evidence of label.evidence) labels.push({ evidence, tone, key: label.aspect_id })
  }
  return labels
}

/** 요소 단추를 눌렀을 때 이동할 리뷰(목록 안 순번)와 강조할 구절. 구절의 위치를 알 수 없으면 evidence는 null */
export interface RankJump {
  index: number
  evidence: Evidence | null
}

const EVALUATED = new Set(['positive', 'neutral', 'negative'])

/** 그 리뷰에서 이 요소의 평가(또는 기타) 라벨 구절들 */
function evidenceOf(review: SituationReview, aspect: AspectId, evaluated: boolean): Evidence[] | null {
  const labels = review.aspects.filter((label) => label.aspect_id === aspect && (evaluated ? EVALUATED.has(label.sentiment) : label.sentiment === 'info'))
  return labels.length > 0 ? labels.flatMap((label) => label.evidence) : null
}

/** 위치가 맞는 구절 가운데 원문에서 먼저 나오는 것 */
function firstPlaced(text: string, evidence: readonly Evidence[]): Evidence | null {
  const placed = checkEvidence(text, evidence).placed
  if (placed.length === 0) return null
  return placed.reduce((best, item) => (item.range[0] < best.range[0] ? item : best)).evidence
}

/**
 * 요소 단추를 눌렀을 때 이동할 곳. top_aspects는 평가(긍정·보통·부정)한 리뷰 수라서(명세 609행) 평가 라벨을 먼저 찾는다.
 * 순서: 평가 구절을 칠할 수 있는 첫 리뷰 → 평가 라벨이 있는 첫 리뷰(위치 없음) → 기타(info)로 같은 순서. 라벨이 없으면 null.
 */
export function rankJump(reviews: readonly SituationReview[], aspect: AspectId): RankJump | null {
  for (const evaluated of [true, false]) {
    for (const [index, review] of reviews.entries()) {
      const evidence = evidenceOf(review, aspect, evaluated)
      const placed = evidence && firstPlaced(review.text, evidence)
      if (placed) return { index, evidence: placed }
    }
    const index = reviews.findIndex((review) => evidenceOf(review, aspect, evaluated) !== null)
    if (index >= 0) return { index, evidence: null }
  }
  return null
}

/** 요소 단추 아래 안내. 구절로 이동했으면 null(기본 안내를 둔다) */
export function rankNote(aspect: AspectId, jump: RankJump | null): string | null {
  const name = ASPECTS[aspect].name
  if (jump === null) return `이 묶음 리뷰에서 '${name}' 근거 구절을 찾지 못했어요.`
  return jump.evidence === null ? `'${name}' 근거 구절의 위치를 알 수 없어 그 리뷰로 이동했어요.` : null
}

/** 이동할 리뷰의 순번(rankJump와 같음). 없으면 -1 */
export function firstReviewWith(reviews: readonly SituationReview[], aspect: AspectId): number {
  return rankJump(reviews, aspect)?.index ?? -1
}
