import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import type { ReferenceUpdate, SituationGroup, SituationReview, Situations } from '../api/types'
import { SituationGroupView, SituationsView } from './SituationsPage'

// 6단계: 상황별 리뷰를 정적 렌더링으로 본다. 묶음 바꾸기·더 보기·요소 단추 이동은 브라우저 검사에서 따로 본다.
// 리뷰와 건수는 FE가 지어낸 시험용 값이다.

const textOf = (html: string) => html.replace(/<[^>]+>/g, '')
const noop = () => {}

const mixed = '조작은 손맛이 좋은데 맵은 길 찾기가 어렵고 UI 팁도 있어요'
function at(phrase: string) {
  const start = mixed.indexOf(phrase)
  return { text: phrase, start, end: start + phrase.length }
}

function review(id: string, over: Partial<SituationReview> = {}): SituationReview {
  return {
    review_id: id,
    text: `리뷰 ${id} 본문`,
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

const first = review('r1', {
  text: mixed,
  refunded: true,
  steam_recommended: false,
  situations: ['beginner', 'refunded'],
  aspects: [
    { aspect_id: 'control_combat', sentiment: 'positive', evidence: [at('손맛이 좋은데')] },
    { aspect_id: 'world', sentiment: 'negative', evidence: [at('길 찾기가 어렵고')] },
    { aspect_id: 'ui', sentiment: 'info', evidence: [at('UI 팁도')] },
  ],
})

const beginner: SituationGroup = {
  situation_id: 'beginner',
  review_count: 6,
  years_used: 4,
  is_short: true,
  threshold_minutes: null,
  top_aspects: [
    { aspect_id: 'world', review_count: 7 },
    { aspect_id: 'difficulty', review_count: 4 },
    { aspect_id: 'control_combat', review_count: 3 },
  ],
  reviews: [first, review('r2'), review('r3'), review('r4'), review('r5'), review('r6')],
}
const top: SituationGroup = { situation_id: 'top_playtime', review_count: 1, years_used: 4, is_short: true, threshold_minutes: 11337, top_aspects: [], reviews: [review('t1')] }
const refunded: SituationGroup = { situation_id: 'refunded', review_count: 1, years_used: 4, is_short: true, threshold_minutes: null, top_aspects: [], reviews: [review('f1', { refunded: true, situations: ['refunded'] })] }
const emptyRefund: SituationGroup = { ...refunded, review_count: 0, reviews: [] }
const after: SituationGroup = { situation_id: 'after_update', review_count: 30, years_used: 4, is_short: false, threshold_minutes: null, top_aspects: [], reviews: [review('a1', { situations: ['after_update'] })] }

const update: ReferenceUpdate = { date: '2025-06-07T07:34:24+09:00', title: '패치', before_count: 188, after_count: 220, display: true, hidden_reason: null }

function data(groups: SituationGroup[] | null): Situations {
  return { app_id: 7, analysis_status: groups ? 'ready' : 'overall_only', last_published_at: null, groups }
}

function renderPage(groups: SituationGroup[] | null, selected: string | null = null) {
  return renderToStaticMarkup(
    <MemoryRouter>
      <SituationsView data={data(groups)} update={update} selected={selected} onSelect={noop} />
    </MemoryRouter>,
  )
}

function renderGroup(group: SituationGroup, limit = 2, extra: Partial<Parameters<typeof SituationGroupView>[0]> = {}) {
  return renderToStaticMarkup(<SituationGroupView group={group} update={update} limit={limit} activeAspect={null} note={null} expandId={null} onMore={noop} onRank={noop} {...extra} />)
}

describe('상황별 리뷰 화면 틀(v3 474행)', () => {
  const html = renderPage([beginner, top, refunded, after])
  const text = textOf(html)

  it('제목과 묶음 단추를 서버 순서대로 보이고, 주소에 없으면 첫 묶음을 고른다', () => {
    expect(text).toContain('어떤 경험이 궁금한가요?')
    const names = ['처음 시작한 사람의 리뷰', '가장 오래 플레이한 사람의 리뷰', '환불한 사람의 리뷰', '업데이트 이후에 쓴 리뷰'].map((name) => html.indexOf(`${name}</button>`))
    expect(names.every((index) => index >= 0)).toBe(true)
    expect(names).toEqual([...names].sort((a, b) => a - b))
    expect(html).toMatch(/aria-pressed="true"[^>]*>처음 시작한 사람의 리뷰</)
  })

  // 2026-12-14 FE 담당자 요청: 제목 옆에 분류 조건을 작은 글씨로 둔다(이전 단언은 제목만 있는 <h3>였다)
  it('주소의 묶음을 고른다. 틀린 묶음이면 첫 묶음', () => {
    expect(renderPage([beginner, top], 'top_playtime')).toMatch(/<h3>가장 오래 플레이한 사람의 리뷰 <small class="sitcond">\(작성 당시 플레이 188시간 이상\)<\/small><\/h3>/)
    expect(renderPage([beginner, top], 'what')).toMatch(/<h3>처음 시작한 사람의 리뷰 <small class="sitcond">\(작성 당시 플레이 2시간 미만\)<\/small><\/h3>/)
  })

  it('화면 말은 요소이고, 상황별 리뷰로 비율이나 긍정·부정 건수를 만들지 않는다(명세 533행)', () => {
    expect(text).not.toContain('속성')
    expect(text).not.toContain('%')
    expect(text).not.toMatch(/긍정 \d+건|부정 \d+건/)
  })

  it('groups가 null이면 분석 전 안내를 보인다', () => {
    const notice = textOf(renderPage(null))
    expect(notice).toContain('아직 요소별 분석이 없는 게임이에요')
    expect(notice).not.toContain('처음 시작한 사람의 리뷰')
  })

  it('알 수 있는 묶음이 하나도 없으면 안내를 보인다', () => {
    expect(textOf(renderPage([]))).toContain('상황별 리뷰 묶음이 응답에 없어요')
  })
})

// 2026-12-14 FE 담당자 요청으로 바뀐 요구사항(중복 설명 줄이기):
//  - 제목 옆 괄호에 분류 조건(작은 글씨), 제목 아래에는 "리뷰 N건"만
//  - 요소 단추 아래 안내 '이 묶음에서 그 요소를 평가한 리뷰 수예요 · 누르면…'를 지우고 그 자리에 고른 기간·정렬 한 줄
// 조건·기간·이후 리뷰 전체 수를 보이는 것, "가장 긴 순서"라고 쓰지 않는 것은 이전과 같게 본다
const OLD_DESCRIPTIONS = ['리뷰예요.', '보여 줘요', '이 묶음에서 그 요소를 평가한 리뷰 수예요', '첫 근거 구절로 이동해요']

describe('묶음 내용(v3 603행)', () => {
  it('제목(+조건), 건수 줄, 모자람 안내, 고른 기간·정렬', () => {
    const html = renderGroup(beginner)
    const text = textOf(html)
    expect(html).toContain('<h3>처음 시작한 사람의 리뷰 <small class="sitcond">(작성 당시 플레이 2시간 미만)</small></h3>')
    // 제목 바로 아래 줄은 건수만
    expect(html).toContain('</h3><p class="muted groupcount">리뷰 6건</p>')
    expect(text).toContain('조건에 맞는 리뷰가 6건뿐이에요.')
    expect(text).toContain('최근 4년간의 리뷰에서 골라 최신순으로 표시해요.')
    for (const old of OLD_DESCRIPTIONS) expect(text).not.toContain(old)
  })

  it('가장 오래 플레이한 사람은 기준 시간을 적고, "가장 긴 순서"라고 쓰지 않는다', () => {
    const text = textOf(renderGroup(top))
    expect(text).toContain('(작성 당시 플레이 188시간 이상)')
    expect(text).not.toContain('긴 순서')
  })

  it('업데이트 이후 묶음은 날짜와 이후 리뷰 전체 수를 적는다', () => {
    const html = renderGroup(after)
    const text = textOf(html)
    expect(html).toContain('<h3>업데이트 이후에 쓴 리뷰 <small class="sitcond">(2025.06.07 업데이트 이후)</small></h3>')
    expect(html).toContain('<p class="muted groupcount">리뷰 30건</p>')
    expect(text).toContain('업데이트 이후 리뷰 220건 중 최신순으로 표시해요.')
    for (const old of OLD_DESCRIPTIONS) expect(text).not.toContain(old)
  })

  it('많이 말한 요소 3개를 단추로 보인다(아이콘 · 이름 · 건수). 서버 순서 그대로. 단추 바로 아래에 고른 기간·정렬', () => {
    const html = renderGroup(beginner)
    const buttons = [...html.matchAll(/<button type="button" class="rankbtn[^"]*"[^>]*>(.*?)<\/button>/g)].map((match) => textOf(match[1]))
    expect(buttons).toEqual(['맵·월드 · 7건', '난이도 · 4건', '조작·전투 · 3건'])
    expect(html).toContain('class="cic"')
    expect(html).toMatch(/<\/button><\/div><p class="muted countnote" role="status">최근 4년간의 리뷰에서 골라 최신순으로 표시해요\.<\/p>/)
  })

  it('많이 말한 요소가 없으면([]) 단추 줄을 숨기고, 고른 기간·정렬 줄은 건수 줄 아래에 그대로 둔다', () => {
    const html = renderGroup(top)
    expect(html).not.toContain('rankbtn')
    expect(textOf(html)).not.toContain('그 요소를 평가한 리뷰 수')
    expect(html.match(/class="muted countnote"/g)).toHaveLength(1)
    expect(textOf(html)).toContain('최근 4년간의 리뷰에서 골라 최신순으로 표시해요.')
  })

  it('고른 요소 단추는 눌린 상태로, 이동 안내가 있으면 보인다', () => {
    const html = renderGroup(beginner, 2, { activeAspect: 'world', note: '안내 문장' })
    expect(html).toMatch(/class="rankbtn active"[^>]*aria-pressed="true"[^>]*>.*?맵·월드/)
    expect(textOf(html)).toContain('안내 문장')
  })
})

describe('리뷰 목록과 더 보기', () => {
  it('처음 2건만 보이고 "이 묶음의 리뷰 더 보기"와 표시 건수를 적는다', () => {
    const html = renderGroup(beginner)
    expect(html.match(/<article class="review"/g)).toHaveLength(2)
    expect(textOf(html)).toContain('이 묶음의 리뷰 더 보기')
    expect(textOf(html)).toContain('리뷰 6건 중 2건 표시')
  })

  it('보이는 개수가 전부면 더 보기를 숨긴다', () => {
    const html = renderGroup(beginner, 6)
    expect(html.match(/<article class="review"/g)).toHaveLength(6)
    expect(textOf(html)).not.toContain('더 보기')
    expect(textOf(html)).toContain('리뷰 6건 중 6건 표시')
  })

  it('빈 묶음은 "이 묶음에 해당하는 리뷰가 없어요"만 보이고, 모자람 안내와 더 보기는 없다', () => {
    const text = textOf(renderGroup(emptyRefund))
    expect(text).toContain('이 묶음에 해당하는 리뷰가 없어요')
    expect(text).not.toContain('건뿐이에요')
    expect(text).not.toContain('더 보기')
    expect(text).not.toContain('건 표시')
  })

  it('리뷰마다 이동할 수 있게 리뷰 번호를 단다', () => {
    expect(renderGroup(beginner)).toContain('data-review="r1"')
  })
})

describe('리뷰 카드(설계서 4-8절 (마) 마지막 줄)', () => {
  const html = renderGroup(beginner)

  it('한 리뷰의 구절을 라벨마다 그 감성 색으로 칠하고, 요소 코드를 단다. 기타는 보통 색', () => {
    expect(html).toContain('<mark class="positive" data-asp="control_combat">손맛이 좋은데</mark>')
    expect(html).toContain('<mark class="negative" data-asp="world">길 찾기가 어렵고</mark>')
    expect(html).toContain('<mark class="neutral" data-asp="ui">UI 팁도</mark>')
  })

  it('묶음 리뷰에는 감성 표시를 달지 않는다(v3 bundleReview)', () => {
    expect(html).not.toMatch(/class="stag (pos|neg|neu)"/)
  })

  it('입문자 묶음의 환불 리뷰에 환불 배지를 붙인다', () => {
    expect(html).toContain('<span class="stag refund">환불</span>')
    expect(html.match(/stag refund/g)).toHaveLength(1)
  })

  it('환불 묶음 안에서는 환불 배지를 붙이지 않는다', () => {
    expect(renderGroup(refunded)).not.toContain('stag refund')
  })

  it('추천 여부·작성 당시 시간·도움됨·날짜를 그대로 보인다', () => {
    const text = textOf(html)
    expect(text).toContain('비추천')
    expect(text).toContain('작성 당시 1시간 24분 · 도움됨 3 · 2026.12.08')
  })

  it('이동 대상 리뷰는 펼친 채로 그린다(긴 리뷰가 접혀 구절이 가려지지 않게)', () => {
    const long = review('long', { text: '가'.repeat(300) })
    const group = { ...beginner, reviews: [long] }
    expect(renderGroup(group, 2)).toContain('reviewtext clamped')
    expect(renderGroup(group, 2, { expandId: 'long' })).not.toContain('reviewtext clamped')
  })
})
