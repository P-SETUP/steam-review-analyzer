import { describe, expect, it } from 'vitest'
import type { ReviewItem, ReviewPage } from '../api/types'
import { crossOf } from './crossLine'
import { canLoadMore, currentState, evaluatedTotal, loadingState, reviewListReducer, reviewPlan } from './reviewList'

function item(id: string, sentiment: ReviewItem['sentiment'] = 'positive'): ReviewItem {
  return {
    review_id: id,
    aspect_id: 'story',
    sentiment,
    bin_id: 'b1',
    text: `리뷰 ${id}`,
    evidence: [],
    playtime_at_review_minutes: 100,
    created_at: '2026-11-20T10:00:00+09:00',
    helpful_votes: 1,
    steam_recommended: true,
  }
}

function page(ids: string[], total: number, pageNo = 1, published = '2026-12-03T10:30:00+09:00'): ReviewPage {
  return {
    total,
    page: pageNo,
    page_size: 5,
    analysis_status: 'ready',
    last_published_at: published,
    counts: { sentiment: { positive: total, neutral: 0, negative: 0, info: 2 }, recommended: { recommended: total, not_recommended: 0 } },
    items: ids.map((id) => item(id)),
  }
}

const loaded = (key: string, pageNo: number, data: ReviewPage) => ({ type: 'loaded' as const, key, page: pageNo, pageSize: 5, data })

describe('리뷰 목록 상태(더 보기 이어 붙이기, 설계서 4-7절)', () => {
  const first = reviewListReducer(loadingState('A'), loaded('A', 1, page(['1', '2', '3', '4', '5'], 12)))

  it('1페이지를 받으면 서버의 전체 건수와 칩 숫자를 그대로 가진다', () => {
    expect(first.status).toBe('ready')
    if (first.status !== 'ready') return
    expect(first.items.map((i) => i.review_id)).toEqual(['1', '2', '3', '4', '5'])
    expect(first.total).toBe(12)
    expect(first.counts.sentiment.info).toBe(2)
    expect(first.page).toBe(1)
    expect(canLoadMore(first)).toBe(true)
  })

  it('더 보기: 불러오는 동안에는 다시 누를 수 없고, 받으면 뒤에 붙인다', () => {
    const waiting = reviewListReducer(first, { type: 'more', key: 'A' })
    expect(waiting.status === 'ready' && waiting.more).toBe('loading')
    expect(canLoadMore(waiting)).toBe(false)
    // 불러오는 중에 또 눌러도 상태가 바뀌지 않는다
    expect(reviewListReducer(waiting, { type: 'more', key: 'A' })).toBe(waiting)
    const second = reviewListReducer(waiting, loaded('A', 2, page(['6', '7', '8', '9', '10'], 12, 2)))
    expect(second.status === 'ready' && second.items.map((i) => i.review_id)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'])
    expect(second.status === 'ready' && second.page).toBe(2)
    expect(canLoadMore(second)).toBe(true)
  })

  it('이미 있는 리뷰(리뷰 번호 + 요소 + 감성이 같음)는 붙이지 않고, 끝은 페이지로 판단한다', () => {
    const waiting = reviewListReducer(first, { type: 'more', key: 'A' })
    const second = reviewListReducer(waiting, loaded('A', 2, page(['5', '6'], 7, 2)))
    expect(second.status === 'ready' && second.items.map((i) => i.review_id)).toEqual(['1', '2', '3', '4', '5', '6'])
    // 2페이지 × 5건 = 10 ≥ 전체 7건이라 끝. 붙인 개수(6)로 판단하지 않는다
    expect(canLoadMore(second)).toBe(false)
  })

  it('같은 리뷰라도 감성이 다르면 다른 항목이다', () => {
    const data = page([], 2)
    data.items = [item('1', 'positive'), item('1', 'info')]
    const state = reviewListReducer(loadingState('A'), loaded('A', 1, data))
    expect(state.status === 'ready' && state.items.length).toBe(2)
  })

  it('빈 페이지가 오면 더 보기를 끝낸다', () => {
    const waiting = reviewListReducer(first, { type: 'more', key: 'A' })
    const second = reviewListReducer(waiting, loaded('A', 2, page([], 12, 2)))
    expect(canLoadMore(second)).toBe(false)
  })

  it('조건이 바뀐 뒤에 온 이전 조건의 더 보기 응답은 버린다', () => {
    const waiting = reviewListReducer(first, { type: 'more', key: 'A' })
    // 조건이 B로 바뀌어 B의 1페이지를 받았다
    const other = reviewListReducer(waiting, loaded('B', 1, page(['21', '22'], 2)))
    const late = reviewListReducer(other, loaded('A', 2, page(['6', '7'], 12, 2)))
    expect(late).toBe(other)
    expect(late.status === 'ready' && late.items.map((i) => i.review_id)).toEqual(['21', '22'])
  })

  it('기다리지 않은 페이지(순서가 맞지 않는 응답)는 버린다', () => {
    const stray = reviewListReducer(first, loaded('A', 2, page(['6'], 12, 2)))
    expect(stray).toBe(first)
    const waiting = reviewListReducer(first, { type: 'more', key: 'A' })
    expect(reviewListReducer(waiting, loaded('A', 3, page(['11'], 12, 3)))).toBe(waiting)
  })

  it('지금 조건과 다른 상태는 화면에 내지 않는다(불러오는 중으로 본다)', () => {
    expect(currentState(first, 'A')).toBe(first)
    expect(currentState(first, 'B')).toEqual({ key: 'B', status: 'loading' })
  })

  it('1페이지 실패는 목록 오류, 더 보기 실패는 받은 목록을 남기고 더 보기만 오류', () => {
    const failed = reviewListReducer(loadingState('A'), { type: 'failed', key: 'A', page: 1, message: '서버 오류', retryable: true })
    expect(failed).toEqual({ key: 'A', status: 'error', message: '서버 오류', retryable: true })
    const waiting = reviewListReducer(first, { type: 'more', key: 'A' })
    const moreFailed = reviewListReducer(waiting, { type: 'failed', key: 'A', page: 2, message: '서버 오류', retryable: true })
    expect(moreFailed.status === 'ready' && moreFailed.items.length).toBe(5)
    expect(moreFailed.status === 'ready' && moreFailed.more).toBe('error')
    // 다시 누르면 같은 페이지를 다시 받을 수 있다
    expect(canLoadMore(moreFailed)).toBe(true)
    // 다른 조건의 실패는 버린다
    expect(reviewListReducer(first, { type: 'failed', key: 'B', page: 2, message: 'x', retryable: true })).toBe(first)
  })

  // ---- 독립 검토(2026-12-13)에서 나온 경우 ----

  it('다른 조건이 더 보기를 기다리는 중일 때 온 이전 조건의 응답·실패는 버린다(조건 key로 가린다)', () => {
    // 지금 조건은 B이고 B의 2페이지를 기다리는 중이다. 이때 A의 2페이지가 늦게 온다(페이지 번호는 맞지만 조건이 다르다)
    const b = reviewListReducer(reviewListReducer(loadingState('B'), loaded('B', 1, page(['21', '22', '23', '24', '25'], 9))), { type: 'more', key: 'B' })
    expect(reviewListReducer(b, loaded('A', 2, page(['6', '7'], 12, 2)))).toBe(b)
    expect(reviewListReducer(b, { type: 'failed', key: 'A', page: 2, message: 'x', retryable: true })).toBe(b)
    // A의 더 보기 요청도 B 상태를 바꾸지 않는다
    const idleB = reviewListReducer(loadingState('B'), loaded('B', 1, page(['21'], 9)))
    expect(reviewListReducer(idleB, { type: 'more', key: 'A' })).toBe(idleB)
  })

  it('더 보기 요청이 취소되면(목록을 닫음) 기다림을 풀어, 다시 열었을 때 더 보기를 누를 수 있다', () => {
    const waiting = reviewListReducer(first, { type: 'more', key: 'A' })
    const cancelled = reviewListReducer(waiting, { type: 'moreCancelled', key: 'A' })
    expect(cancelled.status === 'ready' && cancelled.more).toBe('idle')
    expect(cancelled.status === 'ready' && cancelled.items.length).toBe(5)
    expect(canLoadMore(cancelled)).toBe(true)
    // 기다리는 중이 아니거나 다른 조건이면 그대로
    expect(reviewListReducer(first, { type: 'moreCancelled', key: 'A' })).toBe(first)
    expect(reviewListReducer(waiting, { type: 'moreCancelled', key: 'B' })).toBe(waiting)
  })

  it("'전체' 칩 숫자는 긍정 + 보통 + 부정이다. 기타는 넣지 않는다(명세 1-4절)", () => {
    expect(evaluatedTotal({ positive: 5, neutral: 2, negative: 3, info: 4 })).toBe(10)
  })
})

describe('리뷰 요청을 보낼지(평가 0건이면 보내지 않는다, 설계서 4-6절 ④)', () => {
  const counts = (positive: number, neutral: number, negative: number, info = 0) => ({
    positive_count: positive,
    neutral_count: neutral,
    negative_count: negative,
    evaluated_count: positive + neutral + negative,
    info_count: info,
  })

  it('평가 0건이면 아무 요청도 보내지 않는다. 기타만 있어도 같다(기타 리뷰는 이 화면에 보이지 않는다)', () => {
    const none = { positive: false, negative: false, neutral: false, cross: false, all: false }
    expect(reviewPlan(counts(0, 0, 0), true)).toEqual(none)
    expect(reviewPlan(counts(0, 0, 0, 2), true)).toEqual(none)
  })

  it('그 감성이 0건이면 그 감성의 구절 요청만 건너뛴다', () => {
    expect(reviewPlan(counts(3, 0, 0), false)).toEqual({ positive: true, negative: false, neutral: false, cross: false, all: true })
  })

  it("'추천한 사람도…' 문장은 평가 10건 이상일 때만 요청한다(그보다 적으면 어느 쪽도 기준 10건을 못 채운다)", () => {
    expect(reviewPlan(counts(5, 2, 2), false).cross).toBe(false)
    expect(reviewPlan(counts(5, 2, 3), false).cross).toBe(true)
  })

  it('보통 구절은 스위치가 켜져 있고 보통이 1건 이상일 때만 요청한다', () => {
    expect(reviewPlan(counts(5, 2, 3), false).neutral).toBe(false)
    expect(reviewPlan(counts(5, 2, 3), true).neutral).toBe(true)
    expect(reviewPlan(counts(5, 0, 5), true).neutral).toBe(false)
  })

  it('건수가 맞지 않으면(평가 건수 ≠ 세 건수의 합) 요청하지 않는다', () => {
    expect(reviewPlan({ ...counts(5, 2, 3), evaluated_count: 11 }, true).all).toBe(false)
  })
})

describe("'추천한 사람도…' 문장(임시 기준: 그 묶음 10건 이상, 반대 평가 10% 이상. v3 502~503행)", () => {
  const c = (positive: number, neutral: number, negative: number, info = 0) => ({ positive, neutral, negative, info })

  it('추천 쪽은 부정 건수를, 비추천 쪽은 긍정 건수를 센다. 기타는 묶음 건수에 넣지 않는다', () => {
    const cross = crossOf(c(30, 4, 6, 9), c(3, 1, 16, 9))
    expect(cross.recommended).toEqual({ total: 40, count: 6, show: true })
    expect(cross.notRecommended).toEqual({ total: 20, count: 3, show: true })
  })

  it('묶음이 9건이면 보이지 않고 10건이면 보인다', () => {
    expect(crossOf(c(5, 0, 4), c(0, 0, 0)).recommended.show).toBe(false)
    expect(crossOf(c(6, 0, 4), c(0, 0, 0)).recommended.show).toBe(true)
  })

  it('반대 평가가 10% 미만이면 보이지 않는다(57건 중 5건). 딱 10%면 보인다(50건 중 5건)', () => {
    expect(crossOf(c(52, 0, 5), c(0, 0, 0)).recommended.show).toBe(false)
    expect(crossOf(c(45, 0, 5), c(0, 0, 0)).recommended.show).toBe(true)
  })

  it('반대 평가가 0건이면 보이지 않는다', () => {
    expect(crossOf(c(20, 0, 0), c(0, 0, 20)).recommended.show).toBe(false)
    expect(crossOf(c(20, 0, 0), c(0, 0, 20)).notRecommended.show).toBe(false)
  })
})
