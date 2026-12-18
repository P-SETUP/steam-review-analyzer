import type { AnalysisAspect, AnalysisBin, AspectBinCounts, AspectCounts, BinId, GameAnalysis } from '../api/types'
import type { AspectId } from '../constants/aspects'
import { ALL_ASPECT_IDS } from './analysisBins'

// 테스트용 응답을 만드는 도우미. 화면 코드에서는 쓰지 않는다.
const BIN_IDS: BinId[] = ['b1', 'b2', 'b3', 'b4']

const counts = (positive: number, negative: number, evaluated: number): AspectCounts => ({
  positive_count: positive,
  neutral_count: evaluated - positive - negative,
  negative_count: negative,
  evaluated_count: evaluated,
  info_count: 0,
})

/** 구간별 긍정 건수·부정 건수·평가 건수로 속성 하나를 만든다 */
export function aspect(id: AspectId, positive: number[], negative: number[], evaluated: number[] | number = 100): AnalysisAspect {
  const totals = typeof evaluated === 'number' ? positive.map(() => evaluated) : evaluated
  const bins: AspectBinCounts[] = positive.map((value, index) => ({ ...counts(value, negative[index], totals[index]), bin_id: BIN_IDS[index] }))
  const sum = (key: keyof AspectCounts) => bins.reduce((total, bin) => total + bin[key], 0)
  return { aspect_id: id, overall: counts(sum('positive_count'), sum('negative_count'), sum('evaluated_count')), bins }
}

export const BINS: AnalysisBin[] = [
  { bin_id: 'b1', min_minutes: 0, max_minutes_exclusive: 1485, review_count: 200 },
  { bin_id: 'b2', min_minutes: 1485, max_minutes_exclusive: 2944, review_count: 130 },
  { bin_id: 'b3', min_minutes: 2944, max_minutes_exclusive: 4404, review_count: 110 },
  { bin_id: 'b4', min_minutes: 4404, max_minutes_exclusive: null, review_count: 103 },
]

/** 넘긴 속성 외의 나머지는 평가 0건으로 채운 응답 */
export function analysis(aspects: AnalysisAspect[], bins: AnalysisBin[] = BINS): Pick<GameAnalysis, 'bins' | 'aspects'> {
  const given = new Set(aspects.map((item) => item.aspect_id))
  const rest = ALL_ASPECT_IDS.filter((id) => !given.has(id)).map((id) => aspect(id, [0, 0, 0, 0], [0, 0, 0, 0], 0))
  return { bins, aspects: [...aspects, ...rest] }
}
