import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { ReviewItem, ReviewPage } from '../api/types'
import { ReviewCard } from '../components/reviews/ReviewCard'
import { neutralPhrasesOn } from '../constants/features'
import { crossOf } from '../lib/crossLine'
import { loadingState, reviewListReducer, type ReviewListState } from '../lib/reviewList'
import { AllReviewsView, type ReviewFilters } from './aspects/AllReviews'
import { CrossLinesView } from './aspects/CrossLines'
import { PhraseColumn, type PhraseRow } from './aspects/PhraseSection'

// 4단계(요소별 평가 아래쪽)의 화면 조각을 정적 렌더링으로 본다. 클릭·요청·경쟁 상태는 브라우저 검사에서 따로 본다.
// 리뷰와 숫자는 FE가 지어낸 시험용 값이다.

const noop = () => {}

function review(id: string, over: Partial<ReviewItem> = {}): ReviewItem {
  return {
    review_id: id,
    aspect_id: 'story',
    sentiment: 'positive',
    bin_id: 'b1',
    text: `리뷰 ${id} 본문이에요`,
    evidence: [],
    playtime_at_review_minutes: 120,
    created_at: '2026-11-20T10:00:00+09:00',
    helpful_votes: 12,
    steam_recommended: true,
    ...over,
  }
}

describe('리뷰 카드(v3 582~585행)', () => {
  it('추천 여부, 감성, 본문, 작성 당시 시간·도움됨·날짜를 적는다', () => {
    const html = renderToStaticMarkup(<ReviewCard review={review('1')} tone="positive" />)
    expect(html).toContain('rec up')
    expect(html).toContain('추천')
    expect(html).toContain('<span class="stag pos">긍정</span>')
    expect(html).toContain('리뷰 1 본문이에요')
    expect(html).toContain('작성 당시 2시간 · 도움됨 12 · 2026.11.20')
  })

  it('비추천·부정', () => {
    const html = renderToStaticMarkup(<ReviewCard review={review('1', { steam_recommended: false })} tone="negative" />)
    expect(html).toContain('rec down')
    expect(html).toContain('비추천')
    expect(html).toContain('<span class="stag neg">부정</span>')
  })

  it('감성을 주지 않으면 감성 표시가 없다', () => {
    expect(renderToStaticMarkup(<ReviewCard review={review('1')} />)).not.toContain('stag')
  })

  it('작성 당시 플레이타임이 없으면 "플레이 시간 정보 없음"이라고 적는다(0시간이라고 하지 않는다)', () => {
    const html = renderToStaticMarkup(<ReviewCard review={review('1', { playtime_at_review_minutes: null })} tone="positive" />)
    expect(html).toContain('플레이 시간 정보 없음 · 도움됨 12')
    expect(html).not.toContain('작성 당시')
    expect(html).not.toContain('null')
  })

  it('마크업을 뺀 글자가 260자를 넘으면 접고 전문 보기 단추를 둔다. 260자면 접지 않는다', () => {
    const long = renderToStaticMarkup(<ReviewCard review={review('1', { text: `[b]${'가'.repeat(261)}[/b]` })} />)
    expect(long).toContain('clamped')
    expect(long).toContain('전문 보기')
    expect(long).toContain('aria-expanded="false"')
    const exact = renderToStaticMarkup(<ReviewCard review={review('1', { text: `[b]${'가'.repeat(260)}[/b]` })} />)
    expect(exact).not.toContain('clamped')
    expect(exact).not.toContain('전문 보기')
  })

  it('근거 구절을 서버 위치로 칠하고, 위치가 없는 구절은 칠하지 않고 따로 적는다', () => {
    const text = '보스전은 재밌어요. 맵이 헷갈려요.'
    const html = renderToStaticMarkup(
      <ReviewCard
        review={review('1', { text, evidence: [{ text: '보스전은 재밌어요', start: 0, end: 9 }, { text: '원문에 없는 말', start: null, end: null }] })}
        tone="negative"
      />,
    )
    expect(html).toContain('<mark class="negative">보스전은 재밌어요</mark>')
    expect(html).toContain('원문에서 위치를 찾지 못해 강조하지 않은 근거 구절')
    expect(html).toContain('원문에 없는 말')
  })

  it('업데이트 이전·이후 표시는 넣지 않는다(이번 단계에서 뺌)', () => {
    expect(renderToStaticMarkup(<ReviewCard review={review('1')} tone="positive" />)).not.toContain('업데이트')
  })
})

describe('근거 구절 칸(v3 540~543행)', () => {
  const rows = (n: number): PhraseRow[] =>
    Array.from({ length: n }, (_, i) => ({ reviewId: String(i + 1), texts: [`구절 ${i + 1}번이에요`], helpful: 10 - i, playtime: i === 1 ? null : 90 }))
  const column = (props: Partial<Parameters<typeof PhraseColumn>[0]> = {}) =>
    renderToStaticMarkup(
      <PhraseColumn kind="positive" state={{ status: 'ready', rows: rows(7), total: 7 }} limit={5} selected={null} onSelect={noop} onMore={noop} onRetry={noop} {...props} />,
    )

  it('5개만 보이고 더 보기 단추에 (보인 수/전체 수)를 적는다', () => {
    const html = column()
    expect(html).toContain('긍정')
    expect(html.match(/class="phrase pos/g)).toHaveLength(5)
    expect(html).toContain('“구절 1번이에요”')
    expect(html).toContain('도움됨 10 · 1시간 30분')
    expect(html).toContain('구절 더 보기 (5/7)')
  })

  it('모두 보이면 더 보기 대신 구절 수를 적는다', () => {
    const html = column({ limit: 10 })
    expect(html).not.toContain('구절 더 보기')
    expect(html).toContain('구절 7개')
  })

  it('고른 구절은 눌린 상태(aria-pressed)로 알린다', () => {
    const html = column({ selected: 1 })
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1)
    expect(html).toContain('class="phrase pos active"')
  })

  it('플레이타임이 없는 리뷰의 구절', () => {
    expect(column()).toContain('도움됨 9 · 플레이 시간 정보 없음')
  })

  it('그 감성의 리뷰가 100건을 넘으면 도움된 순 100건에서 뽑았다고 적는다', () => {
    expect(column({ state: { status: 'ready', rows: rows(7), total: 101 } })).toContain('도움된 순 100건에서 뽑았어요')
    expect(column({ state: { status: 'ready', rows: rows(7), total: 100 } })).not.toContain('100건에서 뽑았어요')
  })

  it('구절이 없으면 빈 안내', () => {
    expect(column({ state: { status: 'ready', rows: [], total: 0 } })).toContain('이 요소를 긍정으로 평가한 리뷰가 없어요.')
    expect(column({ kind: 'negative', state: { status: 'ready', rows: [], total: 0 } })).toContain('이 요소를 부정으로 평가한 리뷰가 없어요.')
  })

  it('리뷰는 있는데 보여 줄 구절이 없으면 리뷰가 없다고 하지 않는다', () => {
    const html = column({ state: { status: 'ready', rows: [], total: 4 } })
    expect(html).not.toContain('평가한 리뷰가 없어요')
    expect(html).toContain('보여드릴 근거 구절이 없어요')
  })

  it('불러오는 중과 오류는 그 칸 안에만 보인다. 오류에는 다시 시도 단추', () => {
    expect(column({ state: { status: 'loading' } })).toContain('불러오는 중이에요')
    const failed = column({ state: { status: 'error', message: '일시적인 서버 오류가 발생했어요. 다시 시도해 주세요.', retryable: true } })
    expect(failed).toContain('일시적인 서버 오류가 발생했어요')
    expect(failed).toContain('다시 시도</button>')
    expect(column({ state: { status: 'error', message: '요청 정보를 확인할 수 없어요.', retryable: false } })).not.toContain('다시 시도</button>')
  })

  it('보통 칸은 한 리뷰의 구절을 모두 함께 적는다(v3 800행)', () => {
    const html = column({
      kind: 'neutral',
      state: { status: 'ready', rows: [{ reviewId: '1', texts: ['보스전은 재밌어요', '맵이 헷갈려요'], helpful: 3, playtime: 60 }], total: 1 },
    })
    expect(html).toContain('class="phrase neu')
    expect(html).toContain('“보스전은 재밌어요”')
    expect(html).toContain('“맵이 헷갈려요”')
    expect(html).toContain('리뷰 1건의 구절')
  })
})

describe("'추천한 사람도…' 문장(v3 555~558행)", () => {
  const c = (positive: number, neutral: number, negative: number) => ({ positive, neutral, negative, info: 0 })

  it('두 문장 모두 기준을 넘으면 둘 다 보이고, 건수를 서버 값 그대로 적는다', () => {
    const html = renderToStaticMarkup(<CrossLinesView cross={crossOf(c(30, 4, 6), c(3, 1, 16))} onOpen={noop} />)
    expect(html).toContain('게임을 <b>추천한 사람</b>도 이 요소 평가 40건 중 <b class="neg">6건</b>은 아쉽다고 했어요')
    expect(html).toContain('게임을 <b>비추천한 사람</b>도 이 요소 평가 20건 중 <b class="pos">3건</b>은 좋게 평가했어요')
    expect(html.match(/이 리뷰 보기 →/g)).toHaveLength(2)
  })

  it('기준에 못 미치면 아무것도 그리지 않는다', () => {
    expect(renderToStaticMarkup(<CrossLinesView cross={crossOf(c(5, 0, 4), c(0, 0, 3))} onOpen={noop} />)).toBe('')
  })
})

describe('리뷰 전체보기(v3 590~602행)', () => {
  const filters: ReviewFilters = { sentiment: 'all', recommended: 'all', sort: 'helpful' }
  function ready(ids: string[], total: number): ReviewListState {
    const data: ReviewPage = {
      total,
      page: 1,
      page_size: 5,
      analysis_status: 'ready',
      last_published_at: '2026-12-03T10:30:00+09:00',
      counts: { sentiment: { positive: 20, neutral: 4, negative: 6, info: 3 }, recommended: { recommended: 25, not_recommended: 5 } },
      items: ids.map((id) => review(id)),
    }
    return reviewListReducer(loadingState('k'), { type: 'loaded', key: 'k', page: 1, pageSize: 5, data })
  }
  const view = (props: Partial<Parameters<typeof AllReviewsView>[0]> = {}) =>
    renderToStaticMarkup(
      <AllReviewsView name="스토리·세계관·캐릭터" open state={ready(['1', '2', '3', '4', '5'], 30)} filters={filters} onToggle={noop} onFilter={noop} onMore={noop} onRetry={noop} {...props} />,
    )

  it('접혀 있으면 단추만 있고 거르기와 목록이 없다', () => {
    const html = view({ open: false })
    expect(html).toContain('스토리·세계관·캐릭터 리뷰 전체보기')
    expect(html).toContain('aria-expanded="false"')
    expect(html).not.toContain('이 요소 평가')
    expect(html).not.toContain('리뷰 1 본문')
  })

  it('칩 옆 숫자는 서버의 counts 그대로이고, 전체는 긍정 + 보통 + 부정이다', () => {
    const html = view()
    expect(html).toContain('전체 <small>30</small>')
    expect(html).toContain('긍정 <small>20</small>')
    expect(html).toContain('부정 <small>6</small>')
    expect(html).toContain('보통 <small>4</small>')
    expect(html).toContain('추천 <small>25</small>')
    expect(html).toContain('비추천 <small>5</small>')
  })

  it('기타 칩은 보이지 않는다(보일지 팀 협의 중)', () => {
    expect(view()).not.toContain('기타')
  })

  it('전체 건수와 정렬을 적고, 리뷰마다 감성 표시를 단다', () => {
    const html = view()
    expect(html).toContain('리뷰 30건 · 도움된 순')
    expect(html.match(/<article class="review"/g)).toHaveLength(5)
    expect(html).toContain('<span class="stag pos">긍정</span>')
    expect(view({ filters: { ...filters, sort: 'latest' } })).toContain('리뷰 30건 · 최신순')
  })

  it('더 받을 것이 있으면 더 보기 단추, 끝이면 없다', () => {
    expect(view()).toContain('리뷰 더 보기')
    expect(view({ state: ready(['1', '2', '3'], 3) })).not.toContain('리뷰 더 보기')
  })

  it('더 보기를 불러오는 동안에는 단추가 꺼진 상태로 알려진다(포커스를 잃지 않게 disabled 대신 aria-disabled)', () => {
    // 독립 검토(2026-12-13) 뒤 바꿈: 처음에는 disabled를 기대했다. disabled는 누른 단추의 키보드 포커스를 푼다
    const waiting = reviewListReducer(ready(['1', '2', '3', '4', '5'], 30), { type: 'more', key: 'k' })
    const html = view({ state: waiting })
    expect(html).toMatch(/<button[^>]*aria-disabled="true"[^>]*>불러오는 중…/)
    expect(html).not.toContain('리뷰 더 보기')
    expect(view()).toMatch(/<button[^>]*aria-disabled="false"[^>]*>리뷰 더 보기/)
  })

  it('접혀 있을 때는 없는 영역을 가리키지 않는다(aria-controls)', () => {
    expect(view({ open: false })).not.toContain('aria-controls')
    expect(view()).toContain('aria-controls="allReviewBody"')
  })

  it('조건에 맞는 리뷰가 없으면 안내', () => {
    expect(view({ state: ready([], 0) })).toContain('이 조건에 맞는 리뷰가 없어요.')
  })

  it('불러오는 중에는 이전 조건의 숫자와 리뷰를 남기지 않는다', () => {
    const html = view({ state: loadingState('k') })
    expect(html).toContain('불러오는 중이에요')
    expect(html).not.toContain('<small>')
    expect(html).not.toContain('<article')
  })

  it('목록 오류는 이 영역 안에만 보이고 다시 시도 단추가 있다', () => {
    const html = view({ state: { key: 'k', status: 'error', message: '서버에 연결할 수 없어요. 연결 상태를 확인해 주세요.', retryable: true } })
    expect(html).toContain('서버에 연결할 수 없어요')
    expect(html).toContain('다시 시도</button>')
  })

  it('고른 거르기와 정렬은 눌린 상태로 알린다', () => {
    const html = view({ filters: { sentiment: 'negative', recommended: 'recommended', sort: 'latest' } })
    expect(html).toMatch(/<button[^>]*class="active"[^>]*aria-pressed="true"[^>]*>부정/)
    expect(html).toMatch(/<button[^>]*class="active"[^>]*aria-pressed="true"[^>]*>추천/)
    expect(html).toMatch(/<button[^>]*class="active"[^>]*aria-pressed="true"[^>]*>최신순/)
  })
})

describe('보통 근거 구절 스위치(기본 꺼짐, 팀 답 대기)', () => {
  it("설정값이 정확히 'on'일 때만 켜진다. 없거나 다른 값이면 꺼짐", () => {
    expect(neutralPhrasesOn(undefined)).toBe(false)
    expect(neutralPhrasesOn('')).toBe(false)
    expect(neutralPhrasesOn('true')).toBe(false)
    expect(neutralPhrasesOn('on')).toBe(true)
  })
})
