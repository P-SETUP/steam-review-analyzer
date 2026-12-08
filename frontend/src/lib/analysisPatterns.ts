import { PATTERN_RULE } from '../constants/patternPolicy'
import type { AspectId } from '../constants/aspects'
import { BIN_COUNT, exactRate, type AnalysisModel, type AspectSeries } from './analysisBins'

/** 패턴을 찾는 감성: 긍정률 또는 부정률 */
export type PatternTone = 'positive' | 'negative'
export type PatternKind = 'all_positive' | 'all_negative' | 'adjacent_gap' | 'middle_dip' | 'trend'

/** 적용 순서(v22 240행: 위에 적힌 순서대로 적용하며, 한 속성은 먼저 해당한 특징 하나에만 표시) */
export const PATTERN_ORDER: PatternKind[] = ['all_positive', 'all_negative', 'adjacent_gap', 'middle_dip', 'trend']

export const PATTERN_LABEL: Record<PatternKind, string> = {
  all_positive: '모든 구간에서 긍정적',
  all_negative: '모든 구간에서 부정률이 높음',
  adjacent_gap: '인접 구간의 평가 차이가 큼',
  middle_dip: '중간 구간에서 긍정률이 낮음',
  trend: '구간별 평가가 일정한 방향으로 차이 남',
}

const TONE_NAME: Record<PatternTone, string> = { positive: '긍정', negative: '부정' }
// 나눗셈 오차로 경계값(예: 정확히 15%p)이 빠지지 않게 한다
const EPSILON = 1e-9
const atLeast = (value: number, threshold: number) => value >= threshold - EPSILON
const atMost = (value: number, threshold: number) => value <= threshold + EPSILON

export interface Pattern {
  id: AspectId
  tone: PatternTone
  kind: PatternKind
  label: string
  description: string
  /** 패턴을 눌렀을 때 먼저 보여 줄 구간(0부터) */
  bin: number
  /** 인접 구간 차이일 때 차이가 가장 큰 두 구간 중 앞 구간(0부터). 그 밖에는 null */
  gapAt: number | null
}

interface Candidate {
  id: AspectId
  tone: PatternTone
  /** 반올림하지 않은 구간별 비율 */
  values: number[]
  steps: number[]
  span: number
  /** 이웃 구간 차이가 가장 큰 곳(같으면 앞) */
  at: number
}

/** 판정할 수 있는 상태인지. 네 구간 모두 최소 평가 건수를 채워야 한다 */
export type Judgeable = 'ok' | 'held' | 'no_evaluation'

export function judgeable(series: AspectSeries): Judgeable {
  if (series.bins.every((counts) => counts.evaluated === 0)) return 'no_evaluation'
  return series.bins.every((counts) => counts.evaluated >= PATTERN_RULE.minEvaluatedPerBin) ? 'ok' : 'held'
}

function candidate(id: AspectId, series: AspectSeries, tone: PatternTone): Candidate | null {
  if (series.bins.length !== BIN_COUNT || judgeable(series) !== 'ok') return null
  const values = series.bins.map((counts) => exactRate(counts, tone) as number)
  const steps = values.slice(1).map((value, index) => value - values[index])
  let at = 0
  steps.forEach((step, index) => {
    if (Math.abs(step) > Math.abs(steps[at]) + EPSILON) at = index
  })
  return { id, tone, values, steps, span: Math.max(...values) - Math.min(...values), at }
}

const middleDip = (c: Candidate) => Math.min(c.values[0], c.values[3]) - Math.max(c.values[1], c.values[2])

interface Rule {
  kind: PatternKind
  matches: (c: Candidate) => boolean
  /** 같은 유형의 후보가 여럿이면 이 값이 큰 속성을 고른다 */
  score: (c: Candidate) => number
  describe: (c: Candidate) => string
  bin: (c: Candidate) => number
}

// 판정은 반올림 전 비율로 하므로 문구의 숫자도 사실과 어긋나지 않게 적는다.
// 'N% 이상'은 내림(82.6%를 '83% 이상'이라고 하지 않는다), 차이는 정수가 아니면 소수 첫째 자리까지.
const floorPercent = (value: number) => Math.floor(value + EPSILON)
const gap = (value: number) => {
  const rounded = Math.round(value * 10) / 10
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
}

const RULES: Rule[] = [
  {
    kind: 'all_positive',
    matches: (c) => c.tone === 'positive' && atLeast(Math.min(...c.values), PATTERN_RULE.allPositiveMin) && atMost(c.span, PATTERN_RULE.steadyMaxSpan),
    score: (c) => Math.min(...c.values),
    describe: (c) => `모든 구간에서 긍정률 ${floorPercent(Math.min(...c.values))}% 이상 · 최대 차이 ${gap(c.span)}%p`,
    bin: (c) => c.values.indexOf(Math.max(...c.values)),
  },
  {
    kind: 'all_negative',
    matches: (c) => c.tone === 'negative' && atLeast(Math.min(...c.values), PATTERN_RULE.allNegativeMin) && atMost(c.span, PATTERN_RULE.steadyMaxSpan),
    score: (c) => Math.min(...c.values),
    describe: (c) => `모든 구간에서 부정률 ${floorPercent(Math.min(...c.values))}% 이상`,
    bin: (c) => c.values.indexOf(Math.max(...c.values)),
  },
  {
    kind: 'adjacent_gap',
    matches: (c) => atLeast(Math.abs(c.steps[c.at]), PATTERN_RULE.adjacentMinGap),
    // 차이가 같으면 부정률 쪽을 먼저 고른다(v22와 같다)
    score: (c) => Math.abs(c.steps[c.at]) + (c.tone === 'negative' ? 0.1 : 0),
    describe: (c) => `${c.at + 1}구간과 ${c.at + 2}구간의 ${TONE_NAME[c.tone]}률이 ${gap(Math.abs(c.steps[c.at]))}%p 차이 나요.`,
    bin: (c) => c.at + 1,
  },
  {
    kind: 'middle_dip',
    matches: (c) => c.tone === 'positive' && atLeast(middleDip(c), PATTERN_RULE.middleDipMin),
    score: middleDip,
    describe: (c) => `첫 구간과 마지막 구간보다 중간 두 구간의 긍정률이 낮아요. (최대 차이 ${gap(c.span)}%p)`,
    bin: (c) => (c.values[1] <= c.values[2] ? 1 : 2),
  },
  {
    kind: 'trend',
    matches: (c) =>
      atLeast(c.span, PATTERN_RULE.trendMinSpan) &&
      (c.steps.every((step) => atLeast(step, PATTERN_RULE.trendMinStep)) || c.steps.every((step) => atMost(step, -PATTERN_RULE.trendMinStep))),
    score: (c) => c.span,
    describe: (c) =>
      `플레이타임이 긴 집단일수록 ${TONE_NAME[c.tone]}률이 ${c.values[3] > c.values[0] ? '높게' : '낮게'} 나타나요. (첫·마지막 ${gap(c.span)}%p 차이)`,
    bin: () => BIN_COUNT - 1,
  },
]

/**
 * 평가 패턴을 찾는다(v22 daFindPatterns와 같은 절차, 비교는 반올림 전 비율).
 * 규칙을 순서대로 적용하고, 규칙마다 아직 뽑히지 않은 속성 중 점수가 가장 높은 하나만 뽑는다.
 * 그래서 결과는 유형별 대표 속성 1개씩, 최대 5개다. 속성 하나만 넘기면 그 속성이 먼저 해당한 패턴 하나가 나온다.
 */
export function findPatterns(model: AnalysisModel, ids: readonly AspectId[], tones: readonly PatternTone[] = ['positive', 'negative']): Pattern[] {
  const pool: Candidate[] = []
  for (const id of ids) {
    const series = model.aspects[id]
    if (!series) continue
    for (const tone of tones) {
      const found = candidate(id, series, tone)
      if (found) pool.push(found)
    }
  }
  const used = new Set<AspectId>()
  const patterns: Pattern[] = []
  for (const rule of RULES) {
    let best: Candidate | null = null
    for (const c of pool) {
      if (used.has(c.id) || !rule.matches(c)) continue
      if (best === null || rule.score(c) > rule.score(best)) best = c
    }
    if (!best) continue
    used.add(best.id)
    patterns.push({
      id: best.id,
      tone: best.tone,
      kind: rule.kind,
      label: PATTERN_LABEL[rule.kind],
      description: rule.describe(best),
      bin: rule.bin(best),
      gapAt: rule.kind === 'adjacent_gap' ? best.at : null,
    })
  }
  return patterns
}

/** 한 속성의 한 감성에 대한 판정. 보류·패턴 없음·평가 없음·확인 불가를 서로 다른 값으로 돌려준다 */
export type AspectVerdict =
  | { status: 'pattern'; pattern: Pattern }
  | { status: 'none' }
  | { status: 'held' }
  | { status: 'no_evaluation' }
  | { status: 'unresolved' }

export function judgeAspect(model: AnalysisModel, id: AspectId, tone: PatternTone): AspectVerdict {
  const series = model.aspects[id]
  if (!series) return { status: 'unresolved' }
  const state = judgeable(series)
  if (state !== 'ok') return { status: state }
  const pattern = findPatterns(model, [id], [tone])[0]
  return pattern ? { status: 'pattern', pattern } : { status: 'none' }
}

/** 구간 간 최대–최소 차이(%p). 판정할 수 없으면 null (정렬 '구간별 평가 차이가 큰 순'에 쓴다) */
export function rateSpan(series: AspectSeries | null, tone: PatternTone): number | null {
  if (!series || judgeable(series) !== 'ok') return null
  const values = series.bins.map((counts) => exactRate(counts, tone) as number)
  return Math.max(...values) - Math.min(...values)
}
