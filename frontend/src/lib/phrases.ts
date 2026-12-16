// 근거 구절 모음("리뷰에서는 이렇게 말해요")에 넣을 구절을 고른다(계산 층). 화면 모양은 모른다.
// 받는 값: 한 감성의 리뷰 목록(도움된 순, 명세 482행). 고르는 규칙은 FE가 정한다(설계서 4-8절 (마)).
// - 리뷰 1건당 구절 1개. 마크업을 빼고 공백을 하나로 줄인 글자가 최소 글자 수 이상이고, 앞에서 나온 적 없는 첫 구절을 고른다.
// - 스포일러 안이나 경계에 걸친 구절은 넣지 않는다(숨긴 글자가 드러나므로). 스포일러가 있는 리뷰의 위치 없는 구절도 넣지 않는다
//   (스포일러 안의 글인지 알 수 없다). 위치가 틀린 구절은 위치 없는 구절과 같이 다룬다.
// - 받은 리뷰 순서를 그대로 지킨다. 다시 정렬하지 않는다.

import type { Evidence } from '../api/types'
import { TENTATIVE } from '../constants/thresholds'
import { checkEvidence, markSegments, plainPhrase, type Range } from './evidence'
import { parseSteamMarkup, type Segment } from './steamMarkup'

export interface PhraseSource {
  review_id: string
  text: string
  evidence: Evidence[]
}

export interface Phrase {
  reviewId: string
  /** 화면에 적을 구절(마크업을 빼고 공백을 하나로 줄임) */
  text: string
  /** 서버가 준 근거 구절 그대로. 원문에서 칠할 때 쓴다 */
  evidence: Evidence
  /** 서버 위치가 맞아 원문에서 칠할 수 있는지 */
  placed: boolean
}

const tidy = (text: string) => text.replace(/\s+/g, ' ').trim()
/**
 * 사용자에게 보이는 글자 수. 하트(❤️), 피부색 이모지, 가족 이모지처럼 여러 코드가 모여 한 글자로 보이는 것도 1로 센다(ISSUE-060).
 * 화면에 적을지 정할 때만 쓴다. 서버의 start·end는 UTF-16 그대로이며 이 함수와 관계없다.
 */
const graphemes = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter('ko', { granularity: 'grapheme' }) : null
const lengthOf = (text: string) => (graphemes ? [...graphemes.segment(text)].length : Array.from(text).length)

/** 원문 범위가 스포일러 조각과 겹치는지 */
function touchesSpoiler(segments: readonly Segment[], [start, end]: Range): boolean {
  return segments.some((segment) => {
    if (segment.spoiler === null || segment.sourceStart === null) return false
    return segment.sourceStart < end && start < segment.sourceStart + segment.text.length
  })
}

interface Candidate {
  /** 화면에 적을 구절(마크업을 빼고 공백을 하나로 줄임) */
  text: string
  evidence: Evidence
  placed: boolean
}

/**
 * 한 리뷰에서 화면에 적어도 되는 구절을 받은 순서대로 모두 고른다(글자 수·중복은 보지 않는다).
 * 스포일러 안이나 경계에 걸친 구절, 스포일러 리뷰의 위치 없는(또는 위치가 틀린) 구절, 글자에 스포일러 태그가 든 구절, 빈 구절은 뺀다.
 */
function candidatesOf(review: PhraseSource): Candidate[] {
  const segments = parseSteamMarkup(review.text)
  const hasSpoiler = segments.some((segment) => segment.spoiler !== null)
  const check = checkEvidence(review.text, review.evidence)
  const candidates: Candidate[] = []
  for (const evidence of review.evidence) {
    const placed = check.placed.find((item) => item.evidence === evidence)
    const unusable = check.unplaced.includes(evidence) || check.invalid.some((item) => item.evidence === evidence)
    let text: string
    if (placed) {
      if (touchesSpoiler(segments, placed.range)) continue
      // 화면에 보이는 글자만 모은다(마크업 태그는 빠진다). 구절 사이에 끼워 넣은 글자('• ', 가로줄의 줄바꿈)는
      // 칠하지 않지만, 그 자리에 띄어쓰기를 둬서 앞뒤 낱말이 붙지 않게 한다.
      const pieces = markSegments(segments, [placed.range])
      const first = pieces.findIndex((piece) => piece.marked)
      let last = -1
      pieces.forEach((piece, index) => {
        if (piece.marked) last = index
      })
      text = tidy(
        pieces
          .slice(first, last + 1)
          .map((piece) => (piece.marked ? piece.text : piece.sourceStart === null ? ' ' : ''))
          .join(''),
      )
    } else if (unusable) {
      if (hasSpoiler) continue
      // 구절 글자 자체에 스포일러 태그가 있으면 넣지 않는다(리뷰에 스포일러 표시가 없어도, ISSUE-061)
      const plain = plainPhrase(evidence.text)
      if (plain === null) continue
      text = tidy(plain)
    } else {
      continue // 빈 구절
    }
    candidates.push({ text, evidence, placed: Boolean(placed) })
  }
  return candidates
}

export function collectPhrases(reviews: readonly PhraseSource[], minLength: number = TENTATIVE.phraseMinLength): Phrase[] {
  const seen = new Set<string>()
  const phrases: Phrase[] = []
  for (const review of reviews) {
    const picked = candidatesOf(review).find((candidate) => lengthOf(candidate.text) >= minLength && !seen.has(candidate.text))
    if (!picked) continue
    seen.add(picked.text)
    phrases.push({ reviewId: review.review_id, text: picked.text, evidence: picked.evidence, placed: picked.placed })
  }
  return phrases
}

/**
 * 한 리뷰의 구절 전부(화면에 적어도 되는 것만, 받은 순서, 같은 구절은 한 번). 보통 근거 구절 줄에 쓴다:
 * 보통은 좋은 점과 아쉬운 점이 섞인 경우가 많아 한 리뷰의 구절을 모두 함께 보인다(v3 796~800행).
 */
export function phraseTextsOf(review: PhraseSource): string[] {
  return [...new Set(candidatesOf(review).map((candidate) => candidate.text))].filter((text) => text !== '')
}

export type PhraseKind = 'positive' | 'negative' | 'neutral'

/** 처음에 골라 둘 구절: 긍정 첫 구절, 없으면 부정 첫 구절(v3 567행). 둘 다 없으면 null. 보통 구절은 처음 고르는 대상이 아니다 */
export function defaultPhrasePick(positiveCount: number, negativeCount: number): { kind: PhraseKind; index: number } | null {
  if (positiveCount > 0) return { kind: 'positive', index: 0 }
  if (negativeCount > 0) return { kind: 'negative', index: 0 }
  return null
}
