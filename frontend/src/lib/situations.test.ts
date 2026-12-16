import { describe, expect, it, vi } from 'vitest'
import type { Evidence, ReferenceUpdate, SituationGroup, SituationLabel, SituationReview } from '../api/types'
import { markSegmentsByTone, resolveToneSpans } from './evidence'
import {
  SITUATION_FIRST,
  SITUATION_STEP,
  SITUATION_TITLE,
  firstReviewWith,
  groupCondition,
  groupRangeLine,
  knownGroups,
  labelsOf,
  shortNote,
  showRefundBadge,
  topAspectsOf,
} from './situations'
import { parseSteamMarkup } from './steamMarkup'

// 6단계: 상황별 리뷰의 계산(명세 3-5절, 설계서 4-6절 ⑤·4-8절 (마)). 값은 FE가 지어낸 시험용 값이다.

function ev(text: string, start: number | null, end: number | null): Evidence {
  return { text, start, end }
}

function review(id: string, over: Partial<SituationReview> = {}): SituationReview {
  return {
    review_id: id,
    text: '본문',
    steam_recommended: true,
    playtime_at_review_minutes: 30,
    created_at: '2026-12-01T10:00:00+09:00',
    helpful_votes: 0,
    refunded: false,
    situations: ['beginner'],
    aspects: [],
    ...over,
  }
}

function group(over: Partial<SituationGroup> = {}): SituationGroup {
  return { situation_id: 'beginner', review_count: 0, years_used: 1, is_short: false, threshold_minutes: null, top_aspects: [], reviews: [], ...over }
}

const update: ReferenceUpdate = { date: '2025-06-07T07:34:24+09:00', title: '패치', before_count: 188, after_count: 220, display: true, hidden_reason: null }

describe('구절마다 감성 색 정하기(설계서 4-8절 (마): 먼저 시작한 구절이 이기고, 같은 색이면 이어 칠한다)', () => {
  it('겹치지 않으면 그대로, 시작 순서로 둔다', () => {
    const spans = resolveToneSpans([
      { range: [10, 14], tone: 'negative', key: 'world' },
      { range: [0, 4], tone: 'positive', key: 'story' },
    ])
    expect(spans).toEqual([
      { start: 0, end: 4, tone: 'positive', keys: ['story'] },
      { start: 10, end: 14, tone: 'negative', keys: ['world'] },
    ])
  })

  it('색이 다른 구절이 겹치면 먼저 시작한 구절을 칠하고, 뒤 구절은 겹치지 않는 부분만 칠한다', () => {
    const spans = resolveToneSpans([
      { range: [0, 6], tone: 'positive', key: 'story' },
      { range: [4, 10], tone: 'negative', key: 'difficulty' },
    ])
    expect(spans).toEqual([
      { start: 0, end: 6, tone: 'positive', keys: ['story', 'difficulty'] },
      { start: 6, end: 10, tone: 'negative', keys: ['difficulty'] },
    ])
  })

  it('색이 같은 구절은 겹치거나 맞닿으면 한 덩어리로 칠하고, 두 요소를 모두 기억한다', () => {
    expect(resolveToneSpans([
      { range: [0, 4], tone: 'negative', key: 'world' },
      { range: [4, 8], tone: 'negative', key: 'ui' },
    ])).toEqual([{ start: 0, end: 8, tone: 'negative', keys: ['world', 'ui'] }])
  })

  it('뒤 구절이 앞 구절 안에 다 들어가면 새로 칠하지 않고, 그 요소는 앞 덩어리에 기억한다(이동할 수 있게)', () => {
    expect(resolveToneSpans([
      { range: [0, 10], tone: 'positive', key: 'story' },
      { range: [2, 5], tone: 'negative', key: 'world' },
    ])).toEqual([{ start: 0, end: 10, tone: 'positive', keys: ['story', 'world'] }])
  })

  it('시작이 같으면 받은 순서가 먼저다', () => {
    expect(resolveToneSpans([
      { range: [0, 3], tone: 'negative', key: 'a' },
      { range: [0, 6], tone: 'positive', key: 'b' },
    ])).toEqual([
      { start: 0, end: 3, tone: 'negative', keys: ['a', 'b'] },
      { start: 3, end: 6, tone: 'positive', keys: ['b'] },
    ])
  })

  it('조각마다 색과 요소를 붙인다. 마크업 태그를 걸친 구절은 글자 조각마다 겹치는 부분만 칠한다', () => {
    const text = '[b]좋은 손맛[/b] 그러나 길 찾기'
    const pieces = markSegmentsByTone(parseSteamMarkup(text), [
      { range: [3, 8], tone: 'positive', key: 'control_combat' },
      { range: [17, 21], tone: 'negative', key: 'world' },
    ])
    const marked = pieces.filter((piece) => piece.marked)
    expect(marked.map((piece) => [piece.text, piece.tone, piece.keys])).toEqual([
      ['좋은 손맛', 'positive', ['control_combat']],
      ['길 찾기', 'negative', ['world']],
    ])
    expect(pieces.filter((piece) => !piece.marked).every((piece) => piece.tone === undefined)).toBe(true)
  })
})

describe('묶음 고르기(명세 3-5절)', () => {
  it('서버가 준 순서를 그대로 쓰고, 모르는 묶음과 같은 묶음의 두 번째는 빼고 콘솔에 남긴다', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const groups = [
      group({ situation_id: 'refunded' }),
      group({ situation_id: 'beginner' }),
      group({ situation_id: 'mystery' as never }),
      group({ situation_id: 'refunded', review_count: 9 }),
      group({ situation_id: 'after_update' }),
    ]
    expect(knownGroups(groups).map((item) => [item.situation_id, item.review_count])).toEqual([
      ['refunded', 0],
      ['beginner', 0],
      ['after_update', 0],
    ])
    expect(warn).toHaveBeenCalledTimes(2)
    warn.mockRestore()
  })

  it('묶음 이름은 v3의 이름이고, 업데이트 이후 묶음도 이름이 있다', () => {
    expect(SITUATION_TITLE).toEqual({
      beginner: '처음 시작한 사람의 리뷰',
      top_playtime: '가장 오래 플레이한 사람의 리뷰',
      refunded: '환불한 사람의 리뷰',
      after_update: '업데이트 이후에 쓴 리뷰',
    })
  })
})

// 2026-12-14 FE 담당자 요청으로 바뀐 요구사항: 묶음 설명 문장(groupDescription)과 '건수 · 기간' 줄(groupCountLine)을 나눴다.
//  - 분류 조건은 제목 옆 괄호(작은 글씨): groupCondition
//  - 제목 아래는 "리뷰 N건"만
//  - 고른 기간·정렬은 요소 단추 아래 한 줄: groupRangeLine (이전 '이 묶음에서 그 요소를 평가한 리뷰 수예요…' 자리)
// 조건과 기간 값, "무작위로 골라 최신순"(명세 602~609행)·"이후 리뷰 중 최신"(616~618행)이라는 뜻은 이전 단언과 같게 본다.
describe('묶음 조건(제목 옆 괄호. 설계서 4-6절 ⑤ 433행: "가장 긴 순서로 골랐어요"는 쓰지 않는다)', () => {
  it('처음 시작한 사람: 2시간 미만', () => {
    expect(groupCondition(group(), null)).toBe('작성 당시 플레이 2시간 미만')
  })

  it('가장 오래 플레이한 사람: 서버의 기준 시간을 내림한 시간으로 적는다', () => {
    expect(groupCondition(group({ situation_id: 'top_playtime', threshold_minutes: 11337 }), null)).toBe('작성 당시 플레이 188시간 이상')
    expect(groupCondition(group({ situation_id: 'top_playtime', threshold_minutes: 229534 }), null)).toBe('작성 당시 플레이 3,825시간 이상')
    expect(groupCondition(group({ situation_id: 'top_playtime', threshold_minutes: 59 }), null)).toBe('작성 당시 플레이 59분 이상')
    expect(groupCondition(group({ situation_id: 'top_playtime', threshold_minutes: null }), null)).toBe('작성 당시 플레이타임 상위 1%')
    expect(groupCondition(group({ situation_id: 'top_playtime', threshold_minutes: 11337 }), null)).not.toContain('긴 순서')
  })

  it('환불한 사람', () => {
    expect(groupCondition(group({ situation_id: 'refunded' }), null)).toBe('Steam 환불 표시')
  })

  it('업데이트 이후: 기준 업데이트 날짜를 적고, 날짜가 없거나 읽을 수 없으면 괄호를 두지 않는다(제목과 같은 말이 된다)', () => {
    expect(groupCondition(group({ situation_id: 'after_update' }), update)).toBe('2025.06.07 업데이트 이후')
    expect(groupCondition(group({ situation_id: 'after_update' }), null)).toBeNull()
    expect(groupCondition(group({ situation_id: 'after_update' }), { ...update, date: '날짜 아님' })).toBeNull()
  })
})

describe('고른 기간과 정렬 줄', () => {
  it('앞의 세 묶음: 뽑은 기간(years_used)에서 골라 최신순으로 보인다는 것을 적는다', () => {
    expect(groupRangeLine(group({ review_count: 30, years_used: 1 }), null)).toBe('최근 1년간의 리뷰에서 골라 최신순으로 표시해요.')
    expect(groupRangeLine(group({ review_count: 15, years_used: 4 }), null)).toBe('최근 4년간의 리뷰에서 골라 최신순으로 표시해요.')
    expect(groupRangeLine(group({ situation_id: 'refunded', years_used: 2 }), update)).toBe('최근 2년간의 리뷰에서 골라 최신순으로 표시해요.')
  })

  it('뽑은 기간이 이상한 값이면 기간을 적지 않는다', () => {
    expect(groupRangeLine(group({ review_count: 3, years_used: 0 }), null)).toBe('조건에 맞는 리뷰를 골라 최신순으로 표시해요.')
  })

  it('업데이트 이후 묶음은 이후 리뷰 전체 수(reference_update.after_count) 가운데 최신순이라고 적는다', () => {
    expect(groupRangeLine(group({ situation_id: 'after_update', review_count: 30 }), update)).toBe('업데이트 이후 리뷰 220건 중 최신순으로 표시해요.')
    expect(groupRangeLine(group({ situation_id: 'after_update', review_count: 30 }), null)).toBe('업데이트 이후 리뷰를 최신순으로 표시해요.')
  })

  it('끝까지 넓혀도 모자라면(is_short) "조건에 맞는 리뷰가 N건뿐이에요". 0건이면 빈 묶음 안내가 따로 나오므로 적지 않는다', () => {
    expect(shortNote(group({ is_short: true, review_count: 5 }))).toBe('조건에 맞는 리뷰가 5건뿐이에요.')
    expect(shortNote(group({ is_short: false, review_count: 5 }))).toBeNull()
    expect(shortNote(group({ is_short: true, review_count: 0 }))).toBeNull()
  })
})

describe('많이 말한 요소(top_aspects): 서버 값 그대로', () => {
  it('순서와 건수는 그대로 두고, 모르는 요소만 뺀다', () => {
    const top = topAspectsOf(group({ top_aspects: [
      { aspect_id: 'world', review_count: 7 },
      { aspect_id: 'nope' as never, review_count: 5 },
      { aspect_id: 'difficulty', review_count: 4 },
    ] }))
    expect(top).toEqual([
      { aspect_id: 'world', review_count: 7 },
      { aspect_id: 'difficulty', review_count: 4 },
    ])
  })
})

describe('환불 배지(설계서 4-6절 ⑤: 환불 리뷰이고 지금 보는 묶음이 환불 묶음이 아닐 때)', () => {
  it('입문자 묶음의 환불 리뷰에 붙는다', () => {
    expect(showRefundBadge(review('1', { refunded: true }), 'beginner')).toBe(true)
    expect(showRefundBadge(review('1', { refunded: true }), 'after_update')).toBe(true)
  })
  it('환불 묶음 안에서는 붙이지 않는다. 환불이 아니면 붙이지 않는다', () => {
    expect(showRefundBadge(review('1', { refunded: true }), 'refunded')).toBe(false)
    expect(showRefundBadge(review('1', { refunded: false }), 'beginner')).toBe(false)
  })
})

describe('리뷰의 요소 라벨 → 칠할 구절', () => {
  it('라벨의 감성 색으로 칠한다. 기타(info)는 보통과 같은 색이다. 요소 코드를 함께 둔다', () => {
    const a = ev('손맛', 0, 2)
    const b = ev('길', 3, 4)
    const c = ev('팁', 5, 6)
    const aspects: SituationLabel[] = [
      { aspect_id: 'control_combat', sentiment: 'positive', evidence: [a] },
      { aspect_id: 'world', sentiment: 'negative', evidence: [b] },
      { aspect_id: 'ui', sentiment: 'info', evidence: [c] },
    ]
    expect(labelsOf(review('1', { aspects }))).toEqual([
      { evidence: a, tone: 'positive', key: 'control_combat' },
      { evidence: b, tone: 'negative', key: 'world' },
      { evidence: c, tone: 'neutral', key: 'ui' },
    ])
  })

  it('모르는 감성이나 요소의 라벨은 칠하지 않는다(색을 지어내지 않는다)', () => {
    const aspects = [
      { aspect_id: 'world', sentiment: 'angry', evidence: [ev('x', 0, 1)] },
      { aspect_id: 'nope', sentiment: 'positive', evidence: [ev('y', 1, 2)] },
    ] as unknown as SituationLabel[]
    expect(labelsOf(review('1', { aspects }))).toEqual([])
  })
})

describe('요소 단추로 이동할 리뷰 찾기', () => {
  const text = '조작은 좋고 맵은 별로'
  const withWorld = (id: string, start: number | null) =>
    review(id, { text, aspects: [{ aspect_id: 'world', sentiment: 'negative', evidence: [ev('맵은 별로', start, start === null ? null : start + 5)] }] })

  it('목록 순서로 그 요소의 구절을 칠할 수 있는 첫 리뷰', () => {
    expect(firstReviewWith([review('a'), withWorld('b', 7), withWorld('c', 7)], 'world')).toBe(1)
  })

  it('칠할 수 있는 구절이 없으면(위치 없음·틀림) 그 요소 라벨이 있는 첫 리뷰. 라벨도 없으면 -1', () => {
    expect(firstReviewWith([withWorld('a', null), withWorld('b', 7)], 'world')).toBe(1)
    expect(firstReviewWith([withWorld('a', null), withWorld('b', 2)], 'world')).toBe(0)
    expect(firstReviewWith([review('a')], 'world')).toBe(-1)
  })
})

describe('보이는 개수(v3 603·631행)', () => {
  it('처음 2건, 더 보기마다 3건', () => {
    expect([SITUATION_FIRST, SITUATION_STEP]).toEqual([2, 3])
  })
})
