// 상세 분석의 계산(7단계, 설계서 4-8절 (라), 명세 1-5·1-6·3-3절).
// 서버 값(구간 경계, 구간 리뷰 수, 요소의 구간별 건수)은 그대로 쓰고, 비율·구간 이름·변화 문장만 여기서 만든다.

import type { AnalysisAspect, AnalysisBin, AspectBinCounts, AspectCounts } from '../api/types'
import { MIN_EVALUATED, TENTATIVE } from '../constants/thresholds'
import { countsProblem } from './aspectStats'
import { josa } from './format'
import { ratePercent } from './rates'

/**
 * 경계(분) → '20시간', '26시간 11분', '45분'. 반올림하지 않는다:
 * 1571분을 '26시간'으로 적으면 26시간~26시간 11분 리뷰가 이름과 다른 구간에 들어 있게 된다(FE 표시 기준, 정해야할것_FE먼저 111번)
 */
export function boundaryText(minutes: number): string {
  if (minutes < 60) return `${minutes}분`
  const hours = Math.floor(minutes / 60).toLocaleString('ko-KR')
  const rest = minutes % 60
  return rest === 0 ? `${hours}시간` : `${hours}시간 ${rest}분`
}

/** 구간 이름. 하한 포함, 상한 미포함(명세 180행). 리뷰가 없는 구간은 '리뷰 없음'(설계서 4-8절 (라)) */
export function binName(bin: AnalysisBin): string {
  if (bin.review_count === 0) return '리뷰 없음'
  const { min_minutes: min, max_minutes_exclusive: max } = bin
  if (max === null) return min === 0 ? '모든 플레이타임' : `${boundaryText(min)} 이상`
  if (min === 0) return `${boundaryText(max)} 미만`
  // 둘 다 시간 단위면 '20~44시간'처럼 줄인다
  if (min % 60 === 0 && max % 60 === 0 && min >= 60) return `${(min / 60).toLocaleString('ko-KR')}~${boundaryText(max)}`
  return `${boundaryText(min)}~${boundaryText(max)}`
}

/** 언급 비율(%): 구간의 요소 평가 건수 ÷ 구간 리뷰 수(명세 162행 '제안'). 긍정률이 아니다. 구간 리뷰가 0건이면 null('—') */
export function shareOf(counts: AspectCounts, bin: AnalysisBin): number | null {
  return ratePercent(counts.evaluated_count, bin.review_count)
}

/** 표의 색 단계 0~4(임시 기준 10%p씩) */
export function shareStep(percent: number): 0 | 1 | 2 | 3 | 4 {
  return Math.max(0, Math.min(4, Math.floor(percent / TENTATIVE.shareStep))) as 0 | 1 | 2 | 3 | 4
}

/** 구간 하나의 긍정·부정 비율. 평가가 10건 미만이면 비율을 만들지 않는다(명세 169행) */
export interface BinRate {
  evaluated: number
  positive: number | null
  negative: number | null
}

export function binRate(counts: AspectCounts): BinRate {
  const n = counts.evaluated_count
  if (n < MIN_EVALUATED) return { evaluated: n, positive: null, negative: null }
  return { evaluated: n, positive: ratePercent(counts.positive_count, n), negative: ratePercent(counts.negative_count, n) }
}

/** 화면에 적는 세 구간의 이름(그래프 축, 표 머리줄, 고른 구간 상세). 구간은 게임마다 리뷰를 3등분한 것이라 시간 범위는 게임마다 다르다 */
export const BIN_ROLES = ['짧은 구간', '중간 구간', '긴 구간'] as const

export interface TrendSentence {
  /** 그래프 위에 적는 한 문장 */
  text: string
  /** 흐린 글자(평가가 모자라거나 정보가 없어 비율을 말하지 않을 때) */
  weak: boolean
}

const notice = (text: string): TrendSentence => ({ text, weak: true })
const observed = (text: string): TrendSentence => ({ text, weak: false })

/** 문장 안의 구간 이름. 처음 나올 때와 두 번째로 나올 때 */
const BIN_FIRST = ['플레이타임이 가장 짧은 구간', '플레이타임이 중간인 구간', '플레이타임이 가장 긴 구간']
const BIN_AGAIN = ['가장 짧은 구간', '중간 구간', '가장 긴 구간']

type Triple = [number, number, number]
type Side = 'positive' | 'neutral' | 'negative'
const SIDE_LABEL = { positive: '긍정 비율', negative: '부정 비율' } as const

const spreadOf = (values: readonly number[]) => Math.max(...values) - Math.min(...values)

/** 화면에 보이는 값의 범위. '92~95%', 두 값이 같으면 '73%' */
function rangeText(values: readonly number[]): string {
  const low = Math.min(...values)
  const high = Math.max(...values)
  return low === high ? `${low}%` : `${low}~${high}%`
}

/** 구간 하나에서 단독으로 가장 많은 감성. 공동 1위면 null. 반올림한 비율이 아니라 건수로 본다 */
function soleTop(counts: AspectCounts): Side | null {
  const list: [Side, number][] = [
    ['positive', counts.positive_count],
    ['neutral', counts.neutral_count],
    ['negative', counts.negative_count],
  ]
  const top = Math.max(...list.map(([, count]) => count))
  const winners = list.filter(([, count]) => count === top)
  return winners.length === 1 ? winners[0][0] : null
}

/**
 * 세 구간의 차이가 gap(10%p) 이상일 때: 어느 구간이 다른지.
 * - 두 구간이 flat(5%p) 안쪽으로 가깝다 → 나머지 한 구간과 그 두 구간의 범위
 * - 계속 오르거나 내린다 → 가장 짧은·가장 긴 구간의 값과 방향
 * - 중간 구간이 가장 높거나 낮다 → 가장 높은 구간과 가장 낮은 구간
 * 차이가 10%p 이상이면 5%p 안쪽인 쌍은 많아야 하나다(둘이면 나머지 쌍도 10%p 미만)
 */
function differenceText(label: string, values: Triple): string {
  const { flat } = TENTATIVE.trend
  const [first, middle, last] = values
  const near = (a: number, b: number) => Math.abs(a - b) < flat
  const apart = near(middle, last) ? 0 : near(first, middle) ? 2 : near(first, last) ? 1 : null
  if (apart !== null) {
    const others = values.filter((_, index) => index !== apart)
    return `${label}은 ${BIN_FIRST[apart]}에서 ${values[apart]}%였고, 나머지 두 구간에서는 ${rangeText(others)}였어요.`
  }
  if ((middle - first) * (last - middle) > 0) {
    return `${label}은 ${BIN_FIRST[0]}에서 ${first}%, ${BIN_AGAIN[2]}에서 ${last}%로, 긴 구간일수록 ${last > first ? '높았어요' : '낮았어요'}.`
  }
  const high = values.indexOf(Math.max(...values))
  const low = values.indexOf(Math.min(...values))
  const [a, b] = high < low ? [high, low] : [low, high]
  return `${label}은 ${BIN_FIRST[a]}에서 ${values[a]}%로 가장 ${a === high ? '높았고' : '낮았고'}, ${BIN_AGAIN[b]}에서 ${values[b]}%로 가장 ${b === high ? '높았어요' : '낮았어요'}.`
}

/** 고른 감성 하나를 설명한다: 차이가 10%p 이상이면 다른 구간, 미만이면 판단 없이 범위만 */
function describeSide(side: 'positive' | 'negative', values: Triple): string {
  const label = SIDE_LABEL[side]
  if (spreadOf(values) >= TENTATIVE.trend.gap) return differenceText(label, values)
  return `${label}은 세 구간 모두 ${rangeText(values)}였어요.`
}

/** 평가가 모자란 구간이 있을 때의 안내. 세 구간을 비교하는 문장은 만들지 않는다 */
function fewText(evaluated: readonly number[]): string {
  const few = evaluated.map((count, index) => ({ count, index })).filter((item) => item.count < MIN_EVALUATED)
  const n = (count: number) => count.toLocaleString('ko-KR')
  if (few.length === 3) {
    if (few.every((item) => item.count === 0)) return '이 요소를 평가한 리뷰가 없어요.'
    return `세 구간 모두 평가가 ${MIN_EVALUATED}건 미만이라 비율을 표시하지 않았어요.`
  }
  if (few.length === 2) {
    const [a, b] = few
    return `${BIN_FIRST[a.index]}(${n(a.count)}건)과 ${BIN_AGAIN[b.index]}(${n(b.count)}건)은 평가가 ${MIN_EVALUATED}건 미만이라 비율을 표시하지 않았어요.`
  }
  const [only] = few
  return `${BIN_FIRST[only.index]}은 평가가 ${only.count === 0 ? '없어' : `${n(only.count)}건뿐이라`} 비율을 표시하지 않았어요.`
}

/** 문장에 쓰는 요소 정보. worried: 선호도에서 '구매할 때 걱정하는 요소'로 고른 요소인지 */
export interface TrendContext {
  name: string
  worried: boolean
}

/**
 * 긍정·부정의 구간 차이가 같고 10%p 이상일 때(상세 분석 보완 3, 2026-12-13 FE 담당자 결정, FE 임시안).
 * 걱정 요소로 고른 요소는 부정, 그 밖에는 긍정 비율을 골라 세 구간의 값을 차례로 적는다
 */
function tiedText(context: TrendContext, positive: Triple, negative: Triple): string {
  const values = context.worried ? negative : positive
  const parts = values.map((value, index) => `${BIN_ROLES[index]}에서 ${value}%`).join(', ')
  return `${context.name}${josa(context.name, 'object')} ${context.worried ? '부정적으로' : '긍정적으로'} 평가한 비율은 ${parts}였어요.`
}

/**
 * 그래프 위의 한 문장(상세 분석 보완 2, 2026-12-13 FE 담당자 결정. 문장을 고르는 규칙과 10%p·5%p는 FE 임시안이고 팀 합의가 아니다).
 * 순서:
 * 1) 구간 건수가 없거나 맞지 않으면(null) 0건으로 치지 않고 정보가 없다고 적는다.
 * 2) 평가 10건 미만인 구간이 있으면 값에 맞는 안내만 적는다(모두 0건 / 모두 10건 미만 / 일부 구간).
 * 3) 어떤 감성을 말할지: 세 구간 모두에서 같은 감성이 단독으로 가장 많으면 그 감성(건수로 판단).
 *    공동 1위가 있거나 구간마다 1위가 다르면 긍정·부정 중 구간 차이가 더 큰 쪽, 차이도 같으면 두 범위.
 * 4) 고른 감성의 구간 차이가 10%p 이상이면 어느 구간이 다른지, 미만이면 범위만. 보통이 세 구간 모두 단독 1위면 그 사실만.
 *    차이가 같고 10%p 이상이면(보완 3) 걱정 요소로 고른 요소는 부정, 그 밖에는 긍정 비율을 세 구간 값으로 적는다.
 * 구간 차이와 범위는 화면에 보이는 반올림한 비율로 잰다(그래프의 숫자와 문장이 어긋나지 않게).
 * 이전 규칙(7단계 보완): 긍정·부정을 한 줄씩, "긴 구간일수록 …이 높아요 (52% → 95% → 92%)", 10건 미만 구간이 있으면 "구간마다 평가가 적어 참고만 하세요"
 */
export function trendSentence(counts: readonly (AspectCounts | null)[], context: TrendContext = { name: '이 요소', worried: false }): TrendSentence {
  if (counts.length !== 3 || counts.some((item) => item === null)) return notice('일부 구간의 평가 정보를 표시할 수 없어 구간끼리 비교하지 않았어요.')
  const list = counts as AspectCounts[]
  const rates = list.map(binRate)
  if (rates.some((rate) => rate.positive === null || rate.negative === null)) return notice(fewText(list.map((item) => item.evaluated_count)))

  const positive = rates.map((rate) => rate.positive) as Triple
  const negative = rates.map((rate) => rate.negative) as Triple
  const tops = list.map(soleTop)
  const common = tops[0] !== null && tops.every((top) => top === tops[0]) ? tops[0] : null
  if (common === 'neutral') return observed('세 구간 모두 보통 평가가 가장 많았어요.')
  if (common !== null) return observed(describeSide(common, common === 'positive' ? positive : negative))

  const gap = spreadOf(positive) - spreadOf(negative)
  if (gap === 0) {
    // 두 쪽의 차이가 같다. 10%p 이상이면 두 범위만으로는 어느 구간이 다른지 알 수 없어 한쪽을 골라 세 값을 적는다(보완 3)
    if (spreadOf(positive) >= TENTATIVE.trend.gap) return observed(tiedText(context, positive, negative))
    return observed(`세 구간의 긍정 비율은 ${rangeText(positive)}, 부정 비율은 ${rangeText(negative)}였어요.`)
  }
  return observed(gap > 0 ? describeSide('positive', positive) : describeSide('negative', negative))
}

/** 플레이타임이 없어 구간에 넣지 않은 리뷰 수(명세 474행). 구간 합이 더 크면 지어내지 않고 0(콘솔에 남김) */
export function unbinnedCount(reviewCount: number | null, bins: readonly AnalysisBin[]): number {
  if (reviewCount === null) return 0
  const sum = bins.reduce((total, bin) => total + bin.review_count, 0)
  if (sum > reviewCount) {
    console.warn(`[상세 분석] 구간 리뷰 합 ${sum}이 표본 ${reviewCount}보다 커요`)
    return 0
  }
  return reviewCount - sum
}

/**
 * 요소의 구간 건수를 분석 응답의 구간 순서로 맞춘다. 없거나 건수가 맞지 않는 구간은 null(그 칸은 '—', 콘솔에 남김).
 * 값을 고쳐 쓰지 않는다
 */
export function aspectBinsOf(aspect: AnalysisAspect, bins: readonly AnalysisBin[]): (AspectBinCounts | null)[] {
  const list = Array.isArray(aspect.bins) ? aspect.bins : []
  return bins.map((bin) => {
    const found = list.find((item) => item?.bin_id === bin.bin_id)
    if (!found) {
      console.warn(`[상세 분석] ${aspect.aspect_id}: ${bin.bin_id} 구간 건수가 응답에 없어요`)
      return null
    }
    const problem = countsProblem(found)
    if (problem) {
      console.warn(`[상세 분석] ${aspect.aspect_id} ${bin.bin_id}: ${problem}`)
      return null
    }
    // 한 리뷰는 요소마다 한 번만 센다(명세 159행). 구간 리뷰 수보다 많으면 100%를 넘는 값이 되므로 그리지 않는다
    if (found.evaluated_count > bin.review_count) {
      console.warn(`[상세 분석] ${aspect.aspect_id} ${bin.bin_id}: 평가 ${found.evaluated_count}건이 구간 리뷰 ${bin.review_count}건보다 많아요`)
      return null
    }
    return found
  })
}

/** 구간을 나눈 방법(제목 옆 'i' 설명). 명세 466행: 플레이타임 순으로 줄 세워 리뷰 수가 같도록 3등분(경계에 몰리면 조금 다를 수 있음, 470행) */
export function basisText(bins: readonly AnalysisBin[]): string {
  const sum = bins.reduce((total, bin) => total + bin.review_count, 0)
  const parts = bins.map((bin) => `${binName(bin)} ${bin.review_count.toLocaleString('ko-KR')}건`).join(' · ')
  return `작성 당시 플레이타임이 있는 리뷰 ${sum.toLocaleString('ko-KR')}건을 플레이타임 순으로 줄 세워, 리뷰 수가 거의 같도록 세 구간으로 나눴어요 (${parts}).`
}
