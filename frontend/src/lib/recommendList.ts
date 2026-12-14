// 추천 응답을 화면에 보이기 전의 처리. 서버가 준 순위·점수·순서는 바꾸지 않는다(명세 3-1절).
// FE가 하는 일은 이름 검색(받은 목록 안에서 거름, 명세 245행)과, 순위 있는 게임과 없는 게임을 나눠 보이는 것뿐이다.

import type { RecommendationAspect, RecommendationItem } from '../api/types'
import { ASPECTS, isAspectId } from '../constants/aspects'
import { MIN_EVALUATED } from '../constants/thresholds'
import type { Preferences } from './preferences'

/** 검색어를 비교하기 좋게 다듬는다. 앞뒤 공백을 빼고 영문은 소문자로 */
export function normalizeQuery(query: string): string {
  return query.trim().toLowerCase()
}

/** 한글 이름이나 영문 이름에 검색어가 들어 있는 게임만 남긴다. 순서는 받은 그대로다. 검색어가 비면 그대로 돌려준다 */
export function filterByName(items: readonly RecommendationItem[], query: string): RecommendationItem[] {
  const q = normalizeQuery(query)
  if (!q) return [...items]
  return items.filter((item) => `${item.name_ko} ${item.name_en}`.toLowerCase().includes(q))
}

/** 순위 있는 게임과 없는 게임으로 나눈다. 각 묶음 안의 순서는 받은 그대로다(다시 정렬하지 않는다) */
export function splitByRank(items: readonly RecommendationItem[]): { ranked: RecommendationItem[]; unranked: RecommendationItem[] } {
  return { ranked: items.filter((item) => item.rank !== null), unranked: items.filter((item) => item.rank === null) }
}

/** 한 게임의 추천 순위·점수(서버 값 그대로). 순위가 없는 게임은 둘 다 null */
export interface RankInfo {
  rank: number | null
  score: number | null
}

/**
 * 추천 응답에서 이 게임(app_id)의 순위·점수를 꺼낸다. 게임 요약 위쪽이 추천 목록과 같은 값을 쓰게 한다.
 * 다시 계산하거나 순서로 순위를 매기지 않는다. 목록에 없으면 null(표시하지 않는다)
 */
export function rankOf(items: readonly RecommendationItem[], appId: number): RankInfo | null {
  const found = items.find((item) => item.app_id === appId)
  return found ? { rank: found.rank, score: found.score } : null
}

/** 순위가 없는 이유. 서버가 이유를 주지 않으므로 응답에 있는 값(분석 상태, 평가 0건인 요소)으로만 적는다 */
export function unrankedReason(item: RecommendationItem): string {
  if (item.analysis_status === 'not_analyzed' || item.aspects === null) return '아직 분석하지 않은 게임이에요'
  const zero = item.aspects.filter((aspect) => aspect.evaluated_count === 0)
  // 화면이 모르는 요소 id는 이름으로 적지 않는다(2단계 보완 H). 콘솔 기록은 화면 쪽에서 한다
  const missing = zero.filter((aspect) => isAspectId(aspect.aspect_id)).map((aspect) => ASPECTS[aspect.aspect_id].name)
  if (missing.length > 0) return `${missing.join(', ')} 평가가 없어 점수를 내지 않았어요`
  // 평가 없는 요소가 모두 모르는 id면 '평가가 없다'고 하지 않는다
  if (zero.length > 0) return '평가 정보를 표시하기 어려운 게임이에요'
  // 명세에 없는 경우(평가가 모두 있는데 순위가 없음). 이유를 지어내지 않는다
  return '점수를 내지 않은 게임이에요'
}

/**
 * 순위 있는 추천 카드의 표본 근거 문구(명세 v0.3.2 3-1절: FE가 aspects[].evaluated_count와 10건 기준으로 정한다).
 * 서버 점수는 평가 10건 미만 요소를 50점 쪽으로 당겨 계산한다(같은 절의 표본 보정). 그 요소가 몇 개인지만 알린다.
 * 문구는 서현의 제안 그대로, 자리는 v3의 "전체 플레이타임 리뷰 기준" 줄을 대신한다(2026-12-14 서현 결정).
 * 요소가 없거나 4개가 아니면(명세에 없는 응답) 문구를 만들지 않는다
 */
export function sampleBasisLabel(aspects: readonly RecommendationAspect[] | null): string | null {
  if (aspects === null || aspects.length !== 4) return null
  const short = aspects.filter((aspect) => aspect.evaluated_count < MIN_EVALUATED).length
  if (short === 0) return '4개 요소 평가 근거 확보'
  if (short === aspects.length) return '전체 요소 표본 부족'
  return '일부 요소 표본 부족'
}

/** 선호도를 한 줄 글자로 만든다(순서 포함). 더 보기를 펼칠 때의 선호도를 기록하는 데 쓴다 */
export function prefsKeyOf(preferences: Preferences): string {
  return `${preferences.positive.join(',')}|${preferences.negative.join(',')}`
}

/**
 * 주소의 더 보기(?more=1)를 지금 지킬지. 펼칠 때의 선호도 키(moreFor, 기록 상태에 둠)와 지금 선호도가 같으면 지킨다.
 * moreFor가 없으면(새 탭에서 주소를 바로 연 경우) 지킨다(2단계 보완 A)
 */
export function keepMoreOpen(moreFor: string | undefined, prefsKey: string): boolean {
  return moreFor === undefined || moreFor === prefsKey
}
