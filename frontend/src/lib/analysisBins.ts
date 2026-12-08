import type { AnalysisBin, AspectCounts, BinId, GameAnalysis, Sentiment } from '../api/types'
import { ASPECT_GROUPS, type AspectId } from '../constants/aspects'
import { pickSelected } from './evidenceGroups'

/** 화면에 늘어놓는 순서: 명세 1-3의 범주 순 15개 */
export const ALL_ASPECT_IDS: AspectId[] = ASPECT_GROUPS.flatMap((group) => group.ids)
export const BIN_COUNT = 4

export interface Counts {
  positive: number
  neutral: number
  negative: number
  evaluated: number
}

export interface BinInfo {
  id: BinId
  /** 0부터. 화면에는 index + 1 구간으로 적는다 */
  index: number
  name: string
  range: string
  reviewCount: number
}

export interface AspectSeries {
  overall: Counts
  /** 구간 순서(BinInfo.index)와 같은 순서의 건수 4개 */
  bins: Counts[]
}

export interface AnalysisModel {
  bins: BinInfo[]
  /** 응답에서 확인하지 못한 속성(없음·중복·구간 누락)은 null */
  aspects: Record<AspectId, AspectSeries | null>
}

const ZERO: Counts = { positive: 0, neutral: 0, negative: 0, evaluated: 0 }

function toCounts(row: AspectCounts): Counts {
  return { positive: row.positive_count, neutral: row.neutral_count, negative: row.negative_count, evaluated: row.evaluated_count }
}

/** 경계값을 반올림 없이 적는다: 0분, 45분, 24시간, 24시간 45분 */
export function formatBoundary(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours === 0) return `${rest}분`
  const hourText = `${hours.toLocaleString('ko-KR')}시간`
  return rest === 0 ? hourText : `${hourText} ${rest}분`
}

/** 구간은 [min, max). 마지막 구간은 상한이 없다(명세 1-6) */
export function binRange(bin: Pick<AnalysisBin, 'min_minutes' | 'max_minutes_exclusive'>): string {
  if (bin.max_minutes_exclusive === null) return `${formatBoundary(bin.min_minutes)} 이상`
  return `${formatBoundary(bin.min_minutes)} ~ ${formatBoundary(bin.max_minutes_exclusive)} 미만`
}

/**
 * 응답을 화면용으로 정리한다. 구간 경계와 개수는 서버가 준 값만 쓴다(구간 산정은 BE·AI 담당).
 * 구간이 네 개가 아니거나 구간 ID·경계가 겹치면 무엇이 맞는지 알 수 없으므로 null(확인 불가)을 돌려준다.
 */
export function buildAnalysisModel(analysis: Pick<GameAnalysis, 'bins' | 'aspects'>): AnalysisModel | null {
  const { bins, aspects } = analysis
  if (!bins || !aspects) return null
  if (bins.length !== BIN_COUNT || new Set(bins.map((bin) => bin.bin_id)).size !== BIN_COUNT) return null
  const ordered = [...bins].sort((a, b) => a.min_minutes - b.min_minutes)
  // 마지막 구간만 상한이 없고, 앞 구간의 상한은 다음 구간의 시작을 넘지 않아야 한다(명세 1-6). 어긋나면 이름을 붙이지 않는다
  const consistent = ordered.every((bin, index) => {
    const next = ordered[index + 1]
    if (!next) return bin.max_minutes_exclusive === null
    return bin.max_minutes_exclusive !== null && bin.min_minutes < bin.max_minutes_exclusive && bin.max_minutes_exclusive <= next.min_minutes
  })
  if (!consistent) return null
  const infos: BinInfo[] = ordered.map((bin, index) => ({
    id: bin.bin_id,
    index,
    name: `${index + 1}구간`,
    range: binRange(bin),
    reviewCount: bin.review_count,
  }))

  const rows = pickSelected(aspects, ALL_ASPECT_IDS)
  const result = {} as Record<AspectId, AspectSeries | null>
  ALL_ASPECT_IDS.forEach((id, position) => {
    const row = rows[position]
    if (row === null || !Array.isArray(row.bins)) {
      result[id] = null
      return
    }
    const perBin = infos.map((info) => {
      const matches = row.bins.filter((bin) => bin.bin_id === info.id)
      return matches.length === 1 ? toCounts(matches[0]) : null
    })
    result[id] = perBin.every((counts) => counts !== null) ? { overall: toCounts(row.overall), bins: perBin as Counts[] } : null
  })
  return { bins: infos, aspects: result }
}

/** 고른 구간의 감성별 건수를 먼저 더한다. 비율은 더한 건수로 계산한다(구간별 비율의 평균이 아니다) */
export function sumBins(series: AspectSeries, selected: readonly boolean[]): Counts {
  return series.bins.reduce<Counts>(
    (sum, counts, index) =>
      selected[index]
        ? {
            positive: sum.positive + counts.positive,
            neutral: sum.neutral + counts.neutral,
            negative: sum.negative + counts.negative,
            evaluated: sum.evaluated + counts.evaluated,
          }
        : sum,
    ZERO,
  )
}

/** 네 구간 평가 건수의 합. 구간이 없는 리뷰가 있으면 overall과 다를 수 있어 구간 화면에서는 이 값을 쓴다 */
export function totalEvaluated(series: AspectSeries): number {
  return series.bins.reduce((sum, counts) => sum + counts.evaluated, 0)
}

/** 반올림하지 않은 비율(%). 평가 0건이면 null */
export function exactRate(counts: Counts, sentiment: Sentiment): number | null {
  return counts.evaluated > 0 ? (counts[sentiment] * 100) / counts.evaluated : null
}

export function sentimentRecord(counts: Counts): Record<Sentiment, number> {
  return { positive: counts.positive, neutral: counts.neutral, negative: counts.negative }
}
