import type { AnalysisAspect, AspectCounts } from '../api/types'
import { ASPECTS, type AspectId } from '../constants/aspects'
import { FIT_RULE, MIN_FOR_TAGS } from '../constants/thresholds'
import { tierOf } from './aspectStats'
import { ALL_NEUTRAL_TEXT, shownSide, usableCounts, wantTieOf, wantVerdictOf, type Side } from './fit'
import { josa } from './format'
import { ratePercent } from './rates'

// 게임 요약 '내 기준으로 본 평가'의 문단(FE 담당자 결정 2026-12-13, FE 표시 기준. 팀이 합의한 분석 정책이 아니다).
// 구조는 화면 기준 v3 472행: 맨 위 두 줄 → 선호 문단 → 걱정 문단 → 선택 기준 줄.
// 판정은 설계서 4-8절 (사)를 그대로 쓴다(lib/fit.ts). 여기서는 문장만 만든다.
// HTML 글자가 아니라 조각 배열을 돌려주고 화면이 span으로 그린다.

export type Piece =
  | { kind: 'text'; text: string }
  /** 요소 이름. 화면이 아이콘을 붙인다 */
  | { kind: 'aspect'; id: AspectId; text: string }
  /** 강조하는 숫자와 긍정·부정이라는 말 */
  | { kind: 'num'; tone: 'pos' | 'neg'; text: string }
  /** 서버가 준 해시태그 그대로. 글자로만 보이고 누를 수 없다 */
  | { kind: 'tag'; text: string }

export interface FitSummary {
  /** 맨 위 두 줄(선호 1·2순위) */
  lead: [Piece[], Piece[]]
  /** 선호 문단 */
  want: Piece[]
  /** 걱정 문단 */
  worry: Piece[]
  /** "선택 기준 · A / B · C / D" */
  basis: string
}

export interface FitPreferences {
  positive: readonly [AspectId, AspectId]
  negative: readonly [AspectId, AspectId]
}

const UNAVAILABLE = '현재 평가 정보를 표시할 수 없어요'
const MAX_TAGS = 2

const t = (text: string): Piece => ({ kind: 'text', text })
const name = (id: AspectId): Piece => ({ kind: 'aspect', id, text: ASPECTS[id].name })
const num = (tone: 'pos' | 'neg', text: string): Piece => ({ kind: 'num', tone, text })
const count = (value: number) => `${value.toLocaleString('ko-KR')}건`

/** 한 요소의 건수와 태그. 응답에 없거나 건수가 맞지 않으면 null(값을 지어내거나 고쳐 쓰지 않는다) */
interface Entry {
  id: AspectId
  counts: AspectCounts | null
  negativeTags: string[]
}

function entryOf(id: AspectId, aspects: readonly AnalysisAspect[]): Entry {
  const found = aspects.find((aspect) => aspect.aspect_id === id)
  const counts = usableCounts(found?.overall)
  if (!found || counts === null) return { id, counts: null, negativeTags: [] }
  const tags = Array.isArray(found.tags?.negative) ? found.tags.negative.filter((tag) => typeof tag === 'string' && tag.trim() !== '') : []
  return { id, counts, negativeTags: tags }
}

export function buildFitSummary(preferences: FitPreferences, aspects: readonly AnalysisAspect[]): FitSummary {
  const [x1, x2] = preferences.positive.map((id) => entryOf(id, aspects))
  const [y1, y2] = preferences.negative.map((id) => entryOf(id, aspects))
  const first = wantSentence(x1, 1, null)
  const second = wantSentence(x2, 2, first.side)
  return {
    lead: [leadLine(x1), leadLine(x2)],
    want: [...first.pieces, t(' '), ...second.pieces],
    worry: worryParagraph(y1, y2),
    basis: `선택 기준 · ${ASPECTS[x1.id].name} / ${ASPECTS[x2.id].name} · ${ASPECTS[y1.id].name} / ${ASPECTS[y2.id].name}`,
  }
}

/** A. 맨 위 줄: (사)의 판정마다 한 문장 */
function leadLine(entry: Entry): Piece[] {
  const label = ASPECTS[entry.id].name
  const topic = [name(entry.id), t(josa(label, 'topic'))]
  const object = [name(entry.id), t(josa(label, 'object'))]
  if (entry.counts === null) return [...topic, t(` ${UNAVAILABLE}.`)]
  switch (wantVerdictOf(entry.counts)) {
    case 'great':
      return [...object, t(' 중요하게 본다면 기대해도 좋아요.')]
    case 'good':
      return [...object, t(' 중요하게 본다면 좋다는 평가가 더 많아요.')]
    case 'mixed':
      // 평가가 모두 보통이면 '갈려요'라고 하지 않는다(107번)
      if (wantTieOf(entry.counts) === 'allNeutral') return [...topic, t(` ${ALL_NEUTRAL_TEXT}.`)]
      return [...topic, t(' 평가가 갈려요. 구매 전에 확인해보세요.')]
    case 'bad':
      return [...topic, t(' 아쉽다는 평가가 더 많아요. 구매 전에 확인해보세요.')]
    case 'few':
      return [...topic, t(' 아직 리뷰가 적어요.')]
    case 'none':
      return [...topic, t(' 아직 평가가 없어요.')]
  }
}

/** B. 선호 문단의 한 문장. before: 1순위가 보여 준 쪽(2순위의 '반면'/'도'를 고른다. 1순위에 보여 준 쪽이 없으면 null) */
function wantSentence(entry: Entry, rank: 1 | 2, before: Side | null): { pieces: Piece[]; side: Side | null } {
  const label = ASPECTS[entry.id].name
  const picked = [t(`${rank}순위로 고른 `), name(entry.id), t(josa(label, 'topic'))]
  if (entry.counts === null) return { pieces: [...picked, t(` ${UNAVAILABLE}.`)], side: null }
  const n = entry.counts.evaluated_count
  const tier = tierOf(n)
  if (tier === 'none') return { pieces: [...picked, t(' 아직 평가가 없어요.')], side: null }
  if (tier === 'few') return { pieces: [...picked, t(` 아직 리뷰가 적어요(${count(n)}).`)], side: null }

  // 긍정과 부정이 같으면 한쪽을 고르지 않고 양쪽을 함께 적는다. 태그는 붙이지 않고, 다음 문장의 '반면'/'도'도 없다(107번)
  const tie = wantTieOf(entry.counts)
  if (tie !== null) {
    const subject = rank === 1 ? picked : [t('2순위인 '), name(entry.id), t(josa(label, 'topic'))]
    const tail = tie === 'allNeutral' ? ` 평가 ${count(n)} 모두 보통이에요.` : ` 평가 ${count(n)} 중 긍정과 부정이 각각 ${count(entry.counts.positive_count)}이에요.`
    return { pieces: [...subject, t(tail)], side: null }
  }

  const side = shownSide(entry.counts, 'want')
  const tone = side === 'positive' ? 'pos' : 'neg'
  const k = side === 'positive' ? entry.counts.positive_count : entry.counts.negative_count
  let head: Piece[]
  if (rank === 1) head = picked
  else if (before === null) head = [t('2순위인 '), name(entry.id), t(josa(label, 'topic'))]
  else if (before === side) head = [t('2순위인 '), name(entry.id), t(josa(label, 'also'))]
  else head = [t('반면 2순위인 '), name(entry.id), t(josa(label, 'topic'))]

  const body = [...head, t(` ${count(n)} 중 `), num(tone, count(k)), t('이 '), num(tone, side === 'positive' ? '긍정적' : '부정적')]
  // 태그 구절: 부정 쪽을 보여 줄 때만. 평가 건수(부정 건수가 아니다)가 태그 기준(명세 v0.3.1: 10건) 이상이고 서버가 부정 태그를 줬을 때만
  const tags = side === 'negative' && n >= MIN_FOR_TAGS ? entry.negativeTags.slice(0, MAX_TAGS) : []
  if (tags.length === 0) return { pieces: [...body, t('이에요.')], side }
  const tagPieces = tags.flatMap((tag, i): Piece[] => (i === 0 ? [{ kind: 'tag', text: tag }] : [t(' '), { kind: 'tag', text: tag }]))
  return { pieces: [...body, t('이어서, '), ...tagPieces, t(' 관련 리뷰를 읽어보는 게 좋아요.')], side }
}

/** C. 걱정 문단에서 한 요소의 값. noun: 뒤에 쉼표나 '이에요/예요'가 붙는 말 / sentence: 그대로 문장이 되는 말 */
type WorryValue = { form: 'noun'; pieces: Piece[]; plain: string } | { form: 'sentence'; text: string }

function worryValue(entry: Entry): WorryValue {
  if (entry.counts === null) return { form: 'sentence', text: UNAVAILABLE }
  const n = entry.counts.evaluated_count
  const k = entry.counts.negative_count
  const tier = tierOf(n)
  if (tier === 'none') return { form: 'noun', pieces: [t('평가 없음')], plain: '평가 없음' }
  if (tier === 'few') return { form: 'sentence', text: '아직 리뷰가 적어요' }
  if (n >= FIT_RULE.worryPercentMin) {
    const text = `부정 ${ratePercent(k, n)}%`
    return { form: 'noun', pieces: [num('neg', text)], plain: text }
  }
  const text = `부정 ${count(k)}`
  return { form: 'noun', pieces: [t(`${count(n)} 중 `), num('neg', text)], plain: text }
}

function worryParagraph(y1: Entry, y2: Entry): Piece[] {
  const subject = (entry: Entry) => [name(entry.id), t(josa(ASPECTS[entry.id].name, 'topic')), t(' ')]
  const end = (value: WorryValue): Piece[] => (value.form === 'noun' ? [...value.pieces, t(`${josa(value.plain, 'copula')}.`)] : [t(`${value.text}.`)])
  const v1 = worryValue(y1)
  const v2 = worryValue(y2)
  const pieces: Piece[] = [t('걱정 요소로 고른 '), ...subject(y1)]
  // 둘 다 이름처럼 끝나면 한 문장("A는 …, B는 …예요."), 아니면 두 문장으로 나눈다
  if (v1.form === 'noun' && v2.form === 'noun') pieces.push(...v1.pieces, t(', '), ...subject(y2), ...end(v2))
  else pieces.push(...end(v1), t(' '), ...subject(y2), ...end(v2))
  // 볼 근거가 하나도 없으면(둘 다 평가 0건이거나 표시할 수 없음) 근거 안내를 붙이지 않는다
  const hasEvidence = [y1, y2].some((entry) => entry.counts !== null && entry.counts.evaluated_count > 0)
  if (hasEvidence) pieces.push(t(' 아래에서 각 요소의 근거를 확인할 수 있어요.'))
  return pieces
}
