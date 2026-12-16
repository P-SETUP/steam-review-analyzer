import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { Evidence, SituationGroup, SituationReview } from '../api/types'
import { SituationGroupView } from './SituationsPage'

// 6단계 독립 검토 뒤 보완: 이동한 구절 표시, 같은 구절을 두 라벨이 쓸 때, 위치 없는 라벨 구절, 숫자 문구.
// 값은 FE가 지어낸 시험용 값이다.

const text = '조작은 손맛이 좋은데 맵은 길 찾기가 어렵고 UI 팁도 있어요'
const at = (phrase: string): Evidence => {
  const start = text.indexOf(phrase)
  return { text: phrase, start, end: start + phrase.length }
}
const textOf = (html: string) => html.replace(/<[^>]+>/g, '')
const noop = () => {}

function review(id: string, over: Partial<SituationReview> = {}): SituationReview {
  return {
    review_id: id,
    text,
    steam_recommended: true,
    playtime_at_review_minutes: 84,
    created_at: '2026-12-08T14:10:33+09:00',
    helpful_votes: 3,
    refunded: false,
    situations: ['beginner'],
    aspects: [],
    ...over,
  }
}

function group(reviews: SituationReview[]): SituationGroup {
  return {
    situation_id: 'beginner',
    review_count: reviews.length,
    years_used: 4,
    is_short: false,
    threshold_minutes: null,
    top_aspects: [{ aspect_id: 'world', review_count: 4 }],
    reviews,
  }
}

function render(g: SituationGroup, extra: Partial<Parameters<typeof SituationGroupView>[0]> = {}) {
  return renderToStaticMarkup(<SituationGroupView group={g} update={null} limit={2} activeAspect={null} note={null} expandId={null} onMore={noop} onRank={noop} {...extra} />)
}

describe('요소 단추로 이동한 구절(v3 613행: 이동한 구절에 picked)', () => {
  const target = at('길 찾기가 어렵고')
  const r1 = review('r1', {
    aspects: [
      { aspect_id: 'control_combat', sentiment: 'positive', evidence: [at('손맛이 좋은데')] },
      { aspect_id: 'world', sentiment: 'negative', evidence: [target] },
    ],
  })

  it('이동 대상 리뷰의 그 구절에만 picked를 붙인다', () => {
    const html = render(group([r1]), { expandId: 'r1', jumpEvidence: target })
    expect(html).toContain('<mark class="negative picked" data-asp="world">길 찾기가 어렵고</mark>')
    expect(html.match(/picked/g)).toHaveLength(1)
  })

  it('이동하지 않았으면 picked가 없다', () => {
    expect(render(group([r1]))).not.toContain('picked')
  })
})

describe('라벨 구절 처리', () => {
  it('같은 구절 객체를 두 라벨이 함께 써도 두 요소 코드가 모두 붙는다', () => {
    const shared = at('UI 팁도')
    const r = review('r1', {
      aspects: [
        { aspect_id: 'ui', sentiment: 'info', evidence: [shared] },
        { aspect_id: 'world', sentiment: 'negative', evidence: [shared] },
      ],
    })
    const html = render(group([r]))
    expect(html).toMatch(/data-asp="(ui world|world ui)"/)
  })

  it('위치가 없는 라벨 구절은 칠하지 않고 원문 아래에 따로 적는다', () => {
    const r = review('r1', { aspects: [{ aspect_id: 'world', sentiment: 'negative', evidence: [{ text: '길 찾기가 어렵고', start: null, end: null }] }] })
    const html = render(group([r]))
    expect(html).not.toContain('<mark')
    expect(textOf(html)).toContain('원문에서 위치를 찾지 못해 강조하지 않은 근거 구절: 길 찾기가 어렵고')
  })
})

describe('상황별 리뷰로 통계를 만들지 않는다(명세 611행)', () => {
  it('추천·긍정·부정·보통 건수나 비율 문구가 없다', () => {
    const reviews = [review('r1', { steam_recommended: false }), review('r2'), review('r3')]
    const text = textOf(render(group(reviews), { limit: 3 }))
    expect(text).not.toMatch(/(추천|비추천|긍정|부정|보통) ?\d+건/)
    expect(text).not.toMatch(/비율|%/)
  })
})
