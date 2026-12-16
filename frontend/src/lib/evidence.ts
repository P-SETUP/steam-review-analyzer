// 근거 구절 위치 처리(명세 1-10절). 서버가 준 start·end를 그대로 쓰고, 글자로 원문을 다시 찾지 않는다.
// - 위치는 마크업을 지우기 전 원문 기준의 JS 문자열 인덱스(UTF-16), end는 미포함이다. 그래서 원문.slice(start, end)가 구절이다(212·214행).
// - 위치가 null이면 서버가 못 찾은 구절이다. 칠하지 않고 구절만 따로 보인다(217행).
// - 위치가 있는데 범위를 벗어나거나 잘라 낸 글자가 구절과 다르면 칠하지 않는다. 고쳐 쓰거나 다른 곳을 찾지 않는다(설계서 4-8절 (마)).
// - 화면 글자 위치로 옮기는 일은 markSegments가 한다. 마크업 조각마다 원문 위치(sourceStart)를 알고 있어 겹치는 글자만 칠한다(218행).

import type { Evidence } from '../api/types'
import { hasSpoilerTag, parseSteamMarkup, toPlainText, type Segment } from './steamMarkup'

/** 원문(마크업을 지우기 전) 기준 [start, end) */
export type Range = [start: number, end: number]

/** 위치가 틀린 이유. 콘솔 기록과 테스트에 쓴다 */
export type EvidenceProblem = 'partial-null' | 'not-integer' | 'out-of-range' | 'reversed' | 'text-mismatch'

export interface EvidenceCheck {
  /** 위치가 맞는 구절. 받은 순서 그대로 */
  placed: { evidence: Evidence; range: Range }[]
  /** 서버가 위치를 못 찾은 구절(start·end 모두 null) */
  unplaced: Evidence[]
  /** 위치가 있는데 맞지 않는 구절 */
  invalid: { evidence: Evidence; reason: EvidenceProblem }[]
}

function problemOf(text: string, evidence: Evidence): EvidenceProblem | null {
  const { start, end } = evidence
  if (start === null || end === null) return 'partial-null'
  if (!Number.isInteger(start) || !Number.isInteger(end)) return 'not-integer'
  if (start < 0 || end > text.length) return 'out-of-range'
  if (start >= end) return 'reversed'
  if (text.slice(start, end) !== evidence.text) return 'text-mismatch'
  return null
}

/** 서버가 준 근거 구절 위치를 원문에 대어 본다. 빈 구절(공백뿐 포함)은 어느 목록에도 넣지 않는다 */
export function checkEvidence(text: string, evidence: readonly Evidence[]): EvidenceCheck {
  const result: EvidenceCheck = { placed: [], unplaced: [], invalid: [] }
  for (const item of evidence) {
    if (item.text.trim() === '') continue
    if (item.start === null && item.end === null) {
      result.unplaced.push(item)
      continue
    }
    const reason = problemOf(text, item)
    if (reason) result.invalid.push({ evidence: item, reason })
    else result.placed.push({ evidence: item, range: [item.start as number, item.end as number] })
  }
  return result
}

/** 강조 색(화면 기준 v3의 mark 클래스). 상황별 리뷰처럼 구절마다 색이 다를 때 쓴다 */
export type MarkTone = 'positive' | 'neutral' | 'negative' | 'info'

export interface Piece extends Segment {
  marked: boolean
  /** 구절마다 색을 줄 때(markSegmentsByTone)만 붙는다 */
  tone?: MarkTone
  /** 이 조각을 칠한 구절의 요소 코드들(요소 단추로 이동할 때 찾는다). markSegmentsByTone만 붙인다 */
  keys?: string[]
}

/** 색이 있는 강조 범위. key는 그 구절의 요소 코드 */
export interface TonedRange {
  range: Range
  tone: MarkTone
  key: string
}

/** 서로 겹치지 않게 정리한 색 구간 */
export interface ToneSpan {
  start: number
  end: number
  tone: MarkTone
  keys: string[]
}

/**
 * 색이 다른 구절이 섞인 리뷰의 칠할 구간(설계서 4-8절 (마)).
 * - 먼저 시작한 구절을 칠하고, 겹치는 뒤 구절은 겹치지 않는 부분만 칠한다. 시작이 같으면 받은 순서가 먼저다.
 * - 색이 같은 구절은 겹치거나 맞닿으면 한 덩어리로 칠한다(ISSUE-059와 같은 규칙).
 * - 구간마다, 원래 범위가 그 구간과 겹치는 구절의 요소 코드를 모두 기억한다(뒤 구절이 앞 구절에 묻혀도 찾을 수 있게).
 */
export function resolveToneSpans(items: readonly TonedRange[]): ToneSpan[] {
  const ordered = items.map((item, index) => ({ item, index })).sort((a, b) => a.item.range[0] - b.item.range[0] || a.index - b.index)
  const spans: ToneSpan[] = []
  let cursor = -Infinity
  for (const { item } of ordered) {
    const start = Math.max(item.range[0], cursor)
    const end = item.range[1]
    if (start >= end) continue
    const last = spans[spans.length - 1]
    if (last && last.tone === item.tone && start <= last.end) last.end = Math.max(last.end, end)
    else spans.push({ start, end, tone: item.tone, keys: [] })
    cursor = Math.max(cursor, end)
  }
  for (const span of spans) {
    for (const { item } of ordered) {
      if (item.range[0] < span.end && item.range[1] > span.start && !span.keys.includes(item.key)) span.keys.push(item.key)
    }
  }
  return spans
}

/** 겹치거나 맞닿은 범위를 하나로 합친다. 합치지 않으면 강조가 여러 덩어리로 끊겨 이음새가 보인다(ISSUE-059, 설계서 4-8절 (마)) */
function mergeRanges(ranges: readonly Range[]): Range[] {
  const merged: Range[] = []
  for (const [start, end] of [...ranges].sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
    const last = merged[merged.length - 1]
    if (last && start <= last[1]) last[1] = Math.max(last[1], end)
    else merged.push([start, end])
  }
  return merged
}

/**
 * 원문 아래에 따로 적거나 구절 모음에 넣을 수 있는 글자로 바꾼다(마크업 기호를 뺀다).
 * 구절 글자에 스포일러 태그가 들어 있으면 null이다. 위치가 없거나 틀린 구절은 원문의 어디인지 알 수 없어
 * 숨긴 글자인지 가릴 방법이 없으므로, 통째로 보이지 않는다(ISSUE-061).
 */
export function plainPhrase(text: string): string | null {
  if (hasSpoilerTag(text)) return null
  return toPlainText(parseSteamMarkup(text))
}

/**
 * 조각을 범위 하나의 경계에서 한 번 더 자른다(강조 여부는 그대로). 고른 구절만 따로 표시할 때 쓴다:
 * 겹치거나 맞닿은 구절은 한 덩어리로 합쳐 칠하므로, 그 안에서 고른 구절의 자리만 가려내려면 경계에서 잘라야 한다.
 * 조각 안에서는 글자 위치와 원문 위치가 1:1이다(markSegments가 만든 조각).
 */
export function cutPieces(pieces: readonly Piece[], [start, end]: Range): Piece[] {
  return pieces.flatMap((piece) => {
    if (piece.sourceStart === null) return [piece]
    const from = piece.sourceStart
    const to = from + piece.text.length
    const points = [from, ...[start, end].filter((point) => point > from && point < to), to]
    return points.slice(0, -1).map((a, index) => ({ ...piece, text: piece.text.slice(a - from, points[index + 1] - from), sourceStart: a }))
  })
}

/**
 * 글자 조각을 강조 범위(원문 위치) 경계에서 잘라, 조각마다 강조 여부를 붙인다.
 * 원문 위치가 없는 조각(끼워 넣은 글자)은 칠하지 않는다. 범위끼리 겹치거나 맞닿으면 먼저 합쳐서 한 덩어리로 칠한다.
 */
export function markSegments(segments: readonly Segment[], rawRanges: readonly Range[]): Piece[] {
  return cutByRanges(segments, mergeRanges(rawRanges), () => ({}))
}

/**
 * markSegments와 같게 자르되, 구절마다 색이 다르다(상황별 리뷰: 한 리뷰에 긍정·부정 구절이 섞인다).
 * 칠한 조각에는 색(tone)과 요소 코드(keys)를 붙인다. 겹침은 resolveToneSpans의 규칙을 따른다.
 */
export function markSegmentsByTone(segments: readonly Segment[], items: readonly TonedRange[]): Piece[] {
  const spans = resolveToneSpans(items)
  return cutByRanges(
    segments,
    spans.map((span): Range => [span.start, span.end]),
    (index) => ({ tone: spans[index].tone, keys: spans[index].keys }),
  )
}

/** 조각을 겹치지 않는 범위들의 경계에서 자르고, 범위 안에 든 조각에는 marked와 extra(그 범위의 덧붙일 값)를 붙인다 */
function cutByRanges(segments: readonly Segment[], ranges: readonly Range[], extra: (rangeIndex: number) => Partial<Piece>): Piece[] {
  const pieces: Piece[] = []
  for (const segment of segments) {
    if (segment.sourceStart === null) {
      pieces.push({ ...segment, marked: false })
      continue
    }
    const from = segment.sourceStart
    const to = from + segment.text.length
    const cuts = new Set<number>([from, to])
    for (const [start, end] of ranges) {
      if (start > from && start < to) cuts.add(start)
      if (end > from && end < to) cuts.add(end)
    }
    const points = [...cuts].sort((a, b) => a - b)
    for (let index = 0; index < points.length - 1; index += 1) {
      const a = points[index]
      const b = points[index + 1]
      const inside = ranges.findIndex(([start, end]) => a >= start && b <= end)
      pieces.push({
        ...segment,
        text: segment.text.slice(a - from, b - from),
        sourceStart: a,
        marked: inside >= 0,
        ...(inside >= 0 ? extra(inside) : {}),
      })
    }
  }
  return pieces
}
