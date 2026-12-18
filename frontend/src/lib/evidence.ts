// 근거 구절이 원문의 어디에 있는지 찾는다. 명세 3-6: 근거 구절은 원문과 공백만 다를 수 있다.
// 그래서 공백(줄바꿈 포함)을 모두 뺀 글자끼리 비교하고, 찾은 위치를 원문의 실제 위치로 되돌린다.
// 찾지 못한 구절은 위치를 지어내지 않고 unmatched로 돌려준다.

import { parseSteamMarkup, toPlainText, type Segment } from './steamMarkup'

/** 원문(마크업 제외) 기준 [start, end) */
export type Range = [start: number, end: number]

export interface EvidenceMatch {
  ranges: Range[]
  unmatched: string[]
}

function compact(text: string): { chars: string; positions: number[] } {
  let chars = ''
  const positions: number[] = []
  for (let index = 0; index < text.length; index += 1) {
    if (!/\s/.test(text[index])) {
      chars += text[index]
      positions.push(index)
    }
  }
  return { chars, positions }
}

export function findEvidence(plainText: string, evidence: string[]): EvidenceMatch {
  const source = compact(plainText)
  const found: Range[] = []
  const unmatched: string[] = []

  for (const phrase of evidence) {
    // 근거 구절에 마크업이 섞여 있어도 원문과 같은 기준(마크업 제외)으로 비교한다
    const target = compact(toPlainText(parseSteamMarkup(phrase))).chars
    if (!target) continue
    const at = source.chars.indexOf(target)
    if (at === -1) {
      unmatched.push(phrase)
    } else {
      found.push([source.positions[at], source.positions[at + target.length - 1] + 1])
    }
  }

  found.sort((a, b) => a[0] - b[0])
  const ranges: Range[] = []
  for (const range of found) {
    const last = ranges[ranges.length - 1]
    if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1])
    else ranges.push([range[0], range[1]])
  }
  return { ranges, unmatched }
}

export interface Piece extends Segment {
  marked: boolean
}

/** 글자 조각을 강조 범위 경계에서 잘라, 조각마다 강조 여부를 붙인다. */
export function markSegments(segments: Segment[], ranges: Range[]): Piece[] {
  const pieces: Piece[] = []
  let offset = 0
  for (const segment of segments) {
    const end = offset + segment.text.length
    const cuts = new Set<number>([offset, end])
    for (const [start, stop] of ranges) {
      if (start > offset && start < end) cuts.add(start)
      if (stop > offset && stop < end) cuts.add(stop)
    }
    const points = [...cuts].sort((a, b) => a - b)
    for (let index = 0; index < points.length - 1; index += 1) {
      const from = points[index]
      const to = points[index + 1]
      pieces.push({
        ...segment,
        text: segment.text.slice(from - offset, to - offset),
        marked: ranges.some(([start, stop]) => from >= start && to <= stop),
      })
    }
    offset = end
  }
  return pieces
}
