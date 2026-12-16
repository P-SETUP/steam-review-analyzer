import { describe, expect, it, vi } from 'vitest'
import type { Evidence, SituationGroup, SituationLabel, SituationReview } from '../api/types'
import { firstReviewWith, knownGroups, rankJump, rankNote } from './situations'

// 6단계 독립 검토 뒤 보완: 요소 단추 이동은 평가(긍정·보통·부정) 구절을 먼저 찾는다(명세 609행: top_aspects는 평가한 리뷰 수).
// 값은 FE가 지어낸 시험용 값이다.

const text = '조작은 좋고 맵은 별로인데 맵 팁도 있어요'
const ev = (phrase: string, placed = true): Evidence => {
  const start = text.indexOf(phrase)
  return placed ? { text: phrase, start, end: start + phrase.length } : { text: phrase, start: null, end: null }
}

function review(id: string, aspects: SituationLabel[] = []): SituationReview {
  return {
    review_id: id,
    text,
    steam_recommended: true,
    playtime_at_review_minutes: 30,
    created_at: '2026-12-01T10:00:00+09:00',
    helpful_votes: 0,
    refunded: false,
    situations: ['beginner'],
    aspects,
  }
}

const info = (e: Evidence): SituationLabel => ({ aspect_id: 'world', sentiment: 'info', evidence: [e] })
const neg = (e: Evidence): SituationLabel => ({ aspect_id: 'world', sentiment: 'negative', evidence: [e] })

describe('요소 단추로 이동할 리뷰와 구절(rankJump)', () => {
  it('기타(info) 구절만 있는 리뷰보다 평가 구절이 있는 리뷰로 간다', () => {
    const target = ev('맵은 별로')
    expect(rankJump([review('a', [info(ev('맵 팁도'))]), review('b', [neg(target)])], 'world')).toEqual({ index: 1, evidence: target })
  })

  it('한 리뷰에 기타와 평가가 같이 있으면 평가 구절을 고른다', () => {
    const target = ev('맵은 별로')
    expect(rankJump([review('a', [info(ev('조작은')), neg(target)])], 'world')).toEqual({ index: 0, evidence: target })
  })

  it('평가 구절은 위치가 없어도 기타 구절보다 앞선다(그 리뷰로 가고 구절은 없음)', () => {
    expect(rankJump([review('a', [info(ev('맵 팁도'))]), review('b', [neg(ev('맵은 별로', false))])], 'world')).toEqual({ index: 1, evidence: null })
  })

  it('평가 라벨이 하나도 없으면 기타 구절로 간다', () => {
    const tip = ev('맵 팁도')
    expect(rankJump([review('a', [info(tip)])], 'world')).toEqual({ index: 0, evidence: tip })
  })

  it('한 리뷰에 평가 구절이 여럿이면 원문에서 먼저 나오는 구절', () => {
    const later = ev('맵은 별로')
    const earlier = ev('조작은')
    const label: SituationLabel = { aspect_id: 'world', sentiment: 'negative', evidence: [later, earlier] }
    expect(rankJump([review('a', [label])], 'world')).toEqual({ index: 0, evidence: earlier })
  })

  it('그 요소 라벨이 없으면 null. firstReviewWith도 같은 리뷰를 고른다', () => {
    expect(rankJump([review('a')], 'world')).toBeNull()
    expect(firstReviewWith([review('a', [info(ev('맵 팁도'))]), review('b', [neg(ev('맵은 별로'))])], 'world')).toBe(1)
  })
})

describe('요소 단추 아래 안내(rankNote)', () => {
  it('못 찾으면 찾지 못했다고, 위치가 없으면 리뷰로 이동했다고, 구절로 가면 안내 없음', () => {
    expect(rankNote('world', null)).toBe("이 묶음 리뷰에서 '맵·월드' 근거 구절을 찾지 못했어요.")
    expect(rankNote('world', { index: 0, evidence: null })).toBe("'맵·월드' 근거 구절의 위치를 알 수 없어 그 리뷰로 이동했어요.")
    expect(rankNote('world', { index: 0, evidence: ev('맵은 별로') })).toBeNull()
  })
})

describe('한 묶음 안 같은 리뷰 번호(knownGroups)', () => {
  const group = (reviews: SituationReview[]): SituationGroup => ({
    situation_id: 'beginner',
    review_count: reviews.length,
    years_used: 1,
    is_short: false,
    threshold_minutes: null,
    top_aspects: [],
    reviews,
  })

  it('같은 번호가 두 번 오면 첫 번째만 쓰고 콘솔에 남긴다', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const [result] = knownGroups([group([review('a'), review('b'), review('a')])])
    expect(result.reviews.map((item) => item.review_id)).toEqual(['a', 'b'])
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('같은 리뷰가 두 번 와서 첫 번째만 써요: beginner a'))
    warn.mockRestore()
  })

  it('겹치지 않으면 받은 묶음을 그대로 쓴다', () => {
    const original = group([review('a'), review('b')])
    expect(knownGroups([original])[0]).toBe(original)
  })
})
