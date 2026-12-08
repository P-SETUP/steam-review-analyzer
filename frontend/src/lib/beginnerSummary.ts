import type { BeginnerAspect } from '../api/types'
import { ASPECTS, type AspectId } from '../constants/aspects'
import { BEGINNER_MIN_EVALUATED, SUMMARY_RULE } from '../constants/beginnerPolicy'
import { pickSelected } from './evidenceGroups'
import { ratePercent } from './rates'

// 홈 입문 한줄평. AI 없이 문장 틀로 만든다(v22 프로토타입의 규칙을 옮김). 기준값은 임시이며 팀 협의 전이다.

/** 문장에 넣는 짧은 이름(FE 표기). 없으면 속성 이름을 그대로 쓴다 */
const SHORT_NAME: Partial<Record<AspectId, string>> = {
  balance: '밸런스',
  progression: '성장 속도',
  story: '스토리',
  art: '그래픽',
  sound: '사운드',
  tech: '최적화',
  ui: '편의 기능',
  multiplayer: '멀티플레이',
  ops: '운영',
  price: '가격',
}

export type SummaryKind = 'good' | 'mid' | 'concern'

export interface SummaryChip {
  id: AspectId
  name: string
  /** 선호로 고른 속성이면 true(긍정률로 판단), 비선호면 false(부정률로 판단) */
  positive: boolean
  kind: SummaryKind
  label: string
  count: number
  evaluated: number
  percent: number
}

export interface BeginnerSummary {
  line: string
  chips: SummaryChip[]
  /** 평가가 1건 이상이지만 최소 건수에 못 미쳐 판단을 보류한 속성 이름 */
  held: string[]
  /** 입문 구간 평가가 0건인 속성 이름 */
  none: string[]
  /** 응답에 없거나 두 번 들어 있어 집계를 확인하지 못한 속성 이름 */
  unresolved: string[]
}

interface Evaluated extends SummaryChip {
  level: 'high' | 'mid' | 'low'
  weight: number
}

function shortName(id: AspectId): string {
  return SHORT_NAME[id] ?? ASPECTS[id].name
}

/** 받침이 있으면 withFinal, 없으면 withoutFinal을 붙인다. 한글로 끝나지 않으면 withoutFinal */
export function josa(word: string, withFinal: string, withoutFinal: string): string {
  const code = word.charCodeAt(word.length - 1)
  const hasFinal = code >= 0xac00 && code <= 0xd7a3 && (code - 0xac00) % 28 !== 0
  return word + (hasFinal ? withFinal : withoutFinal)
}

function evaluate(aspect: BeginnerAspect, positive: boolean): Evaluated {
  const count = positive ? aspect.positive_count : aspect.negative_count
  const evaluated = aspect.evaluated_count
  // 경계는 반올림하지 않은 비율로 비교한다(count / evaluated >= 기준%)
  const atLeast = (threshold: number) => count * 100 >= threshold * evaluated
  let level: Evaluated['level']
  let kind: SummaryKind
  if (positive) {
    level = atLeast(SUMMARY_RULE.positiveHigh) ? 'high' : atLeast(SUMMARY_RULE.positiveMid) ? 'mid' : 'low'
    kind = level === 'high' ? 'good' : level === 'low' ? 'concern' : 'mid'
  } else {
    level = atLeast(SUMMARY_RULE.negativeHigh) ? 'high' : atLeast(SUMMARY_RULE.negativeMid) ? 'mid' : 'low'
    kind = level === 'low' ? 'good' : 'concern'
  }
  const weight = kind === 'concern' ? (positive || level === 'high' ? 3 : 1) : kind === 'good' ? 2 : 0
  const label =
    kind === 'good'
      ? positive
        ? '좋은 평 많음'
        : '불만 적음'
      : kind === 'mid'
        ? '평 엇갈림'
        : positive
          ? '좋은 평 적음'
          : level === 'high'
            ? '불만 꽤 있음'
            : '불만 조금'
  return {
    id: aspect.aspect_id,
    name: shortName(aspect.aspect_id),
    positive,
    kind,
    label,
    count,
    evaluated,
    percent: ratePercent(count, evaluated) ?? 0,
    level,
    weight,
  }
}

/** form: 0 문장 끝, 1 '~지만', 2 '~고' */
function clause(e: Evaluated, form: 0 | 1 | 2, also = false): string {
  let endings: [string, string, string]
  if (e.kind === 'good') {
    endings = e.positive ? ['좋다는 평이 많아요', '좋다는 평이 많지만', '좋다는 평이 많고'] : ['불만이 적어요', '불만이 적지만', '불만이 적고']
  } else if (e.positive) {
    endings = ['좋다는 평이 많지 않아요', '좋다는 평이 많지 않지만', '좋다는 평이 많지 않고']
  } else {
    endings = e.level === 'high' ? ['불만이 꽤 있어요', '불만이 꽤 있지만', '불만이 꽤 있고'] : ['불만이 조금 있어요', '불만이 조금 있지만', '불만이 조금 있고']
    return `${also ? `${e.name}도` : e.name} ${endings[form]}`
  }
  return `${also ? `${e.name}도` : josa(e.name, '은', '는')} ${endings[form]}`
}

export function buildBeginnerSummary(
  aspects: readonly BeginnerAspect[],
  preferences: { positive: readonly AspectId[]; negative: readonly AspectId[] },
): BeginnerSummary {
  const criteria = [
    ...preferences.positive.map((id) => ({ id, positive: true })),
    ...preferences.negative.map((id) => ({ id, positive: false })),
  ]
  const rows = pickSelected(
    aspects,
    criteria.map((c) => c.id),
  )
  const seen = new Map<AspectId, Evaluated>()
  const held: string[] = []
  const none: string[] = []
  const unresolved: string[] = []
  const push = (list: string[], name: string) => {
    if (!list.includes(name)) list.push(name)
  }

  criteria.forEach((criterion, index) => {
    const row = rows[index]
    const name = shortName(criterion.id)
    if (row === null) return push(unresolved, name)
    if (row.evaluated_count === 0) return push(none, name)
    if (row.evaluated_count < BEGINNER_MIN_EVALUATED) return push(held, name)
    const next = evaluate(row, criterion.positive)
    const previous = seen.get(criterion.id)
    if (!previous || next.weight > previous.weight) seen.set(criterion.id, next)
  })

  const list = [...seen.values()]
  const byWeight = (a: Evaluated, b: Evaluated) => b.weight - a.weight
  const goods = list.filter((e) => e.kind === 'good').sort(byWeight)
  const concerns = list.filter((e) => e.kind === 'concern').sort(byWeight)

  let line: string
  if (goods.length > 0 && concerns.length > 0) line = `${clause(goods[0], 1)}, ${clause(concerns[0], 0)}.`
  else if (goods.length > 1) line = `${clause(goods[0], 2)}, ${clause(goods[1], 0, true)}.`
  else if (goods.length > 0) line = `${clause(goods[0], 0)}.`
  else if (concerns.length > 1) line = `${clause(concerns[0], 2)}, ${clause(concerns[1], 0, true)}.`
  else if (concerns.length > 0) line = `${clause(concerns[0], 0)}.`
  else if (list.length > 0) line = '선택한 항목들은 평이 엇갈려요.'
  else if (unresolved.length === criteria.length) line = '선택한 항목의 입문 평가 정보를 확인하지 못했어요.'
  else line = '선택한 항목의 입문 리뷰가 적어 아직 판단하기 어려워요.'

  const chips: SummaryChip[] = list.map((e) => ({
    id: e.id,
    name: e.name,
    positive: e.positive,
    kind: e.kind,
    label: e.label,
    count: e.count,
    evaluated: e.evaluated,
    percent: e.percent,
  }))
  return { line, chips, held, none, unresolved }
}
