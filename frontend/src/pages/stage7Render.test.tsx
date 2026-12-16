import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import type { AnalysisAspect, AnalysisBin, AspectBinCounts, BinId, GameAnalysis, ReviewItem, ReviewPage } from '../api/types'
import { InfoTip } from '../components/InfoTip'
import type { AspectId } from '../constants/aspects'
import { binRate } from '../lib/playtime'
import { loadingState, reviewListReducer, type ReviewListState } from '../lib/reviewList'
import { AspectReviews } from './aspects/AspectReviews'
import { DetailView } from './DetailPage'
import { BinReviewsView } from './detail/BinReviews'
import { ShareTable } from './detail/ShareTable'
import { BinReadout, TrendChart } from './detail/TrendChart'

// 7단계: 상세 분석을 정적 렌더링으로 본다. 누름·요청·이동은 브라우저 검사에서 따로 본다.
// 구간과 건수는 FE가 지어낸 시험용 값이다.

const textOf = (html: string) => html.replace(/<[^>]+>/g, '')
const noop = () => {}
const countOf = (html: string, part: string) => html.split(part).length - 1

function bin(id: BinId, min: number, max: number | null, reviews: number): AnalysisBin {
  return { bin_id: id, min_minutes: min, max_minutes_exclusive: max, review_count: reviews }
}
function counts(id: BinId, positive: number, neutral: number, negative: number, info = 0): AspectBinCounts {
  return { bin_id: id, positive_count: positive, neutral_count: neutral, negative_count: negative, evaluated_count: positive + neutral + negative, info_count: info }
}
function aspect(id: AspectId, list: AspectBinCounts[]): AnalysisAspect {
  const sum = (key: 'positive_count' | 'neutral_count' | 'negative_count' | 'info_count') => list.reduce((total, item) => total + item[key], 0)
  const overall = { positive_count: sum('positive_count'), neutral_count: sum('neutral_count'), negative_count: sum('negative_count'), info_count: sum('info_count'), evaluated_count: 0 }
  overall.evaluated_count = overall.positive_count + overall.neutral_count + overall.negative_count
  return { aspect_id: id, playtime_median_minutes: 1800, overall, bins: list, summary: null, tags: null }
}

const BINS = [bin('b1', 0, 1571, 200), bin('b2', 1571, 2948, 199), bin('b3', 2948, null, 200)]
// 스토리: 세 구간 모두 10건 이상. 긍정 86% → 60% → 30%(오래 할수록 덜 좋게)
const story = aspect('story', [counts('b1', 24, 0, 4), counts('b2', 6, 1, 3), counts('b3', 3, 2, 5)])
// 맵·월드: 가운데 구간 9건
const world = aspect('world', [counts('b1', 8, 1, 3), counts('b2', 5, 1, 3), counts('b3', 6, 2, 4)])
const control = aspect('control_combat', [counts('b1', 40, 5, 5), counts('b2', 50, 5, 5), counts('b3', 70, 5, 10)])

function data(over: Partial<GameAnalysis> = {}): GameAnalysis {
  return { app_id: 7, analysis_status: 'ready', last_published_at: null, review_count: 600, playtime_median_minutes: 1800, bins: BINS, aspects: [story, world, control], ...over }
}

function renderDetail(over: Partial<GameAnalysis> = {}, selected: AspectId = 'story', mine: AspectId[] = ['story', 'world']) {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const html = renderToStaticMarkup(
    <MemoryRouter>
      <DetailView appId={7} data={data(over)} mine={mine} selected={selected} onSelect={noop} />
    </MemoryRouter>,
  )
  warn.mockRestore()
  return html
}

describe('상세 분석 화면 틀(v3 475행)', () => {
  const html = renderDetail()
  const text = textOf(html)

  it('제목, 구간을 나눈 방법(i), 표와 그래프의 제목이 있다', () => {
    // 상세 분석 보완 2(2026-12-13 FE 담당자): 페이지 안 제목과 표·그래프 제목을 바꿨다
    expect(text).toContain('플레이타임 구간별 리뷰 분석')
    expect(html).toContain('aria-label="구간을 나눈 방법 설명"')
    expect(text).toContain('작성 당시 플레이타임이 있는 리뷰 599건을')
    expect(text).toContain('구간별 요소 언급 비율')
    expect(text).toContain('구간별 긍정·부정 비율')
  })
  it('구간 합이 표본보다 작으면 빠진 리뷰 수를 적는다', () => {
    expect(text).toContain('플레이 시간 정보가 없는 리뷰 1건은 구간에 넣지 않았어요')
    expect(textOf(renderDetail({ review_count: 599 }))).not.toContain('플레이 시간 정보가 없는 리뷰')
  })
  it("화면에는 '속성' 대신 '요소'를 쓴다", () => {
    expect(text).not.toContain('속성')
  })
  it("고른 요소의 변화 카드와 '리뷰 보기' 링크, 10건 미만 안내", () => {
    // 상세 분석 보완 2: 한 문장만. 긴 구간은 부정이 가장 많아 1위가 구간마다 다르다 → 구간 차이가 큰 긍정(86→60→30%)을 말한다
    expect(html).toContain('<p class="trendsay">긍정 비율은 플레이타임이 가장 짧은 구간에서 86%, 가장 긴 구간에서 30%로, 긴 구간일수록 낮았어요.</p>')
    expect(text).toContain('스토리·세계관·캐릭터 리뷰 보기 →')
    expect(text).toContain('평가 10건 미만인 구간은 점 없이 건수만 보여요')
  })
  it('가운데 구간이 10건 미만이면 문장 대신 그 구간을 짚는 안내(흐린 글자)', () => {
    const few = renderDetail({}, 'world')
    expect(few).toContain('class="trendsay muted"')
    expect(textOf(few)).toContain('플레이타임이 중간인 구간은 평가가 9건뿐이라 비율을 표시하지 않았어요.')
  })
  it('구간 정보가 없으면(전체만 분석) 표와 그래프 대신 안내', () => {
    const none = renderDetail({ analysis_status: 'overall_only', bins: null, aspects: null })
    expect(none).not.toContain('<table')
    expect(none).not.toContain('<svg class="lc"')
  })
  it('구간이 셋이 아니면 지어내지 않고 안내', () => {
    const two = renderDetail({ bins: BINS.slice(0, 2) })
    expect(textOf(two)).toContain('구간 정보를 표시할 수 없어요')
    expect(two).not.toContain('<table')
  })
  it('고른 요소가 응답에 없으면 그래프 대신 안내', () => {
    expect(textOf(renderDetail({}, 'sound', ['story']))).toContain('이 요소의 집계가 응답에 없어요')
  })
})

describe('독립 검토 뒤 보완(7단계)', () => {
  it("변화 문장과 표의 색 단계는 임시 기준이라 화면에 '예시 기준'이라고 적는다(설계서 539행)", () => {
    const text = textOf(renderDetail())
    expect(text).toContain('많음 (10%p씩, 예시 기준)')
    // 상세 분석 보완 2: 문장은 늘 적고, 10%p 이상일 때만 다른 구간을 짚는다
    expect(text).toContain('위 문장은 세 구간의 비율 차이가 10%p 이상일 때 다른 구간을 짚어요(예시 기준)')
  })
  it('표에 이름이 있다(화면 낭독기)', () => {
    expect(renderDetail()).toContain('<table class="share" aria-label="플레이타임 구간별 요소 언급 비율">')
  })
  it('구간을 열지 않았을 때는 이름 붙은 빈 영역을 두지 않는다', () => {
    expect(renderDetail()).not.toContain('aria-label="구간 리뷰"')
  })
  it("평가 0건인 요소에는 '리뷰 보기 →'를 두지 않는다(가도 펼칠 리뷰가 없음)", () => {
    const none = aspect('sound', [counts('b1', 0, 0, 0), counts('b2', 0, 0, 0), counts('b3', 0, 0, 0)])
    const html = renderDetail({ aspects: [story, world, control, none] }, 'sound', ['story'])
    expect(textOf(html)).not.toContain('리뷰 보기 →')
    expect(textOf(renderDetail())).toContain('리뷰 보기 →')
  })
})

describe('7단계 보완: 분모 밝히기, 점의 상세 정보, 고른 구간의 두 비율', () => {
  it('표와 그래프의 분모를 기본 화면에 한 번씩 적는다(i를 누르지 않아도)', () => {
    const html = renderDetail()
    const text = textOf(html)
    // 상세 분석 보완 2: 두 분모를 짧게, 앞 구절만 다르게
    expect(html).toContain('<p class="muted ratiobasis">각 구간의 리뷰 중 그 요소를 평가한 리뷰의 비율이에요.</p>')
    expect(html).toContain('<p class="muted ratiobasis">이 요소를 평가한 리뷰 중 긍정·부정 비율이에요.</p>')
    expect(countOf(html, 'class="muted ratiobasis"')).toBe(2)
    expect(text).not.toContain('칸의 %는')
    expect(text).not.toContain('점의 %는')
  })
  it('그래프 점의 상세 정보: 긍정(또는 부정) 건수와 전체 평가 건수', () => {
    const html = renderToStaticMarkup(<TrendChart name="스토리·세계관·캐릭터" bins={BINS} counts={story.bins} rates={story.bins.map(binRate)} openBin={null} onBin={noop} />)
    expect(html).toContain('<title>26시간 11분 미만 · 긍정 24건 / 평가 28건 (86%)</title>')
    expect(html).toContain('<title>26시간 11분 미만 · 부정 4건 / 평가 28건 (14%)</title>')
    expect(html).toContain('26시간 11분 미만 평가 28건, 긍정 24건(86%), 부정 4건(14%)')
  })
  it('고른 구간의 두 비율을 그래프 밖 글자로 크게 적는다(건수와 함께)', () => {
    const html = renderToStaticMarkup(<BinReadout role="짧은 구간" bin={BINS[0]} counts={story.bins[0]} />)
    const text = textOf(html)
    expect(text).toContain('26시간 11분 미만')
    // 상세 분석 보완 2: 분모(평가 건수)는 한 번만, 보통 건수까지
    expect(text).toContain('평가 28건 · 긍정 86%(24건) · 부정 14%(4건) · 보통 0건')
    expect(countOf(text, '평가 28건')).toBe(1)
    expect(html).toContain('aria-live="polite"')
  })
  it('고른 구간이 평가 10건 미만이면 비율 없이 건수만(기존 10건 미만 처리 유지)', () => {
    const text = textOf(renderToStaticMarkup(<BinReadout role="중간 구간" bin={BINS[1]} counts={world.bins[1]} />))
    // 상세 분석 보완 2: 건수는 감성별로도 적는다. 비율은 여전히 없다
    expect(text).toContain('평가 9건 · 긍정 5건 · 부정 3건 · 보통 1건')
    expect(text).toContain('10건 미만이라 비율을 표시하지 않았어요')
    expect(text).not.toContain('%')
  })
  it('그래프 글자 간격은 em으로 준다(390px에서 글자를 키우면 간격도 커짐). 두 줄 이름의 첫 줄은 dy를 덮어쓰지 않는다', () => {
    const html = renderToStaticMarkup(<TrendChart name="스토리·세계관·캐릭터" bins={BINS} counts={story.bins} rates={story.bins.map(binRate)} openBin={null} onBin={noop} />)
    // 상세 분석 보완 2: 축 첫 줄은 '짧은·중간·긴 구간', 시간 범위(xr)와 건수(xn)는 그 아래 줄. 모두 em 간격이라 390px에서 xr을 숨기면 건수가 따라 올라온다
    expect(html).toContain('<text class="xl" x="300" y="198" dy="1.33em"><tspan class="xrole">중간 구간</tspan><tspan class="xr" x="300" dy="1.5em">26시간 11분~</tspan><tspan class="xr" x="300" dy="1.2em">49시간 8분</tspan><tspan class="xn" x="300" dy="1.55em">평가 10건 ›</tspan></text>')
    expect(html).toContain('<text class="xl" x="110" y="198" dy="1.33em"><tspan class="xrole">짧은 구간</tspan><tspan class="xr" x="110" dy="1.5em">26시간 11분 미만</tspan><tspan class="xn" x="110" dy="1.55em">평가 28건 ›</tspan></text>')
    expect(html).toMatch(/<text class="pv pos" x="110" y="61" dy="-1em">86%<\/text>/)
    expect(html).toMatch(/<text class="pv neg" x="300" y="155" dy="1em">30%<\/text>/)
  })
})

describe('상세 분석 보완 2(2026-12-13 FE 담당자): 제목, 한 문장, 축 이름, 고른 구간 상세', () => {
  it('이전 제목과 이전 문장 모양은 남아 있지 않다', () => {
    const html = renderDetail()
    const text = textOf(html)
    expect(text).not.toContain('플레이타임에 따라 어떻게 달라질까요?')
    expect(text).not.toContain('플레이타임에 따른 긍정·부정 변화')
    expect(html).not.toContain('trendline')
    expect(text).not.toMatch(/→ \d+%/)
    expect(countOf(html, 'class="trendsay')).toBe(1)
  })
  it("표와 그래프의 '설명(i)' 단추 이름", () => {
    const html = renderDetail()
    expect(html).toContain('aria-label="구간을 나눈 방법 설명"')
    expect(html).toContain('aria-label="언급 비율 설명"')
    expect(html).toContain('aria-label="긍정·부정 비율 설명"')
  })
  it('그래프 축과 표 머리줄에 짧은·중간·긴 구간이라는 이름이 있다', () => {
    const html = renderDetail()
    for (const role of ['짧은 구간', '중간 구간', '긴 구간']) {
      expect(html).toContain(`<tspan class="xrole">${role}</tspan>`)
      expect(html).toContain(`<b class="binrole">${role}</b>`)
    }
    expect(textOf(html)).toContain('짧은 구간26시간 11분 미만리뷰 200건')
  })
  it('구간을 누르라는 안내', () => {
    expect(textOf(renderDetail())).toContain('구간을 누르면 시간 범위와 건수, 리뷰를 볼 수 있어요')
  })
  it('고른 구간 상세: 구간 이름과 정확한 시간 범위, 평가 건수, 긍정·부정 비율과 건수, 보통 건수', () => {
    // 사이버펑크 2077 조작·전투의 짧은 구간(42시간 11분 미만): 긍정 11·보통 2·부정 8건
    const html = renderToStaticMarkup(<BinReadout role="짧은 구간" bin={bin('b1', 0, 2531, 200)} counts={counts('b1', 11, 2, 8)} />)
    expect(textOf(html)).toBe('짧은 구간 · 42시간 11분 미만평가 21건 · 긍정 52%(11건) · 부정 38%(8건) · 보통 2건')
    expect(html).toContain('<b>짧은 구간</b>')
  })
  it('고른 구간 상세: 건수가 맞지 않는 구간은 정보 없음', () => {
    expect(textOf(renderToStaticMarkup(<BinReadout role="긴 구간" bin={BINS[2]} counts={null} />))).toBe('긴 구간 · 49시간 8분 이상정보 없음')
  })
  it('평가 0건인 요소: "이 요소를 평가한 리뷰가 없어요."(흐린 글자), 세 구간 모두 10건 미만과 구분', () => {
    const none = aspect('sound', [counts('b1', 0, 0, 0), counts('b2', 0, 0, 0), counts('b3', 0, 0, 0)])
    const few = aspect('ui', [counts('b1', 1, 0, 0), counts('b2', 0, 0, 0), counts('b3', 0, 0, 2)])
    const zero = renderDetail({ aspects: [story, none, few] }, 'sound', ['story'])
    expect(zero).toContain('<p class="trendsay muted">이 요소를 평가한 리뷰가 없어요.</p>')
    expect(renderDetail({ aspects: [story, none, few] }, 'ui', ['story'])).toContain('<p class="trendsay muted">세 구간 모두 평가가 10건 미만이라 비율을 표시하지 않았어요.</p>')
  })
  it('한 구간만 10건 미만이어도 나머지 구간의 점과 수치는 그대로 그린다', () => {
    const html = renderDetail({}, 'world')
    expect(countOf(html, 'class="pt pos"')).toBe(2)
    expect(textOf(html)).toContain('67%')
    expect(textOf(html)).toContain('50%')
  })
})

describe('상세 분석 보완 3(2026-12-13 FE 담당자): 폭이 같고 10%p 이상이면 걱정 요소는 부정, 그 밖에는 긍정', () => {
  // P의 거짓 그래픽·아트와 같은 값: 긍정 47→81→96%, 부정 53→15→4%
  const art = aspect('art', [counts('b1', 8, 0, 9), counts('b2', 21, 1, 4), counts('b3', 25, 0, 1)])
  const render = (worried: AspectId[] | undefined, mine: AspectId[]) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <DetailView appId={7} data={data({ aspects: [story, art] })} mine={mine} worried={worried} selected="art" onSelect={noop} />
      </MemoryRouter>,
    )
    warn.mockRestore()
    return html
  }
  const POSITIVE = '<p class="trendsay">그래픽·아트를 긍정적으로 평가한 비율은 짧은 구간에서 47%, 중간 구간에서 81%, 긴 구간에서 96%였어요.</p>'
  const NEGATIVE = '<p class="trendsay">그래픽·아트를 부정적으로 평가한 비율은 짧은 구간에서 53%, 중간 구간에서 15%, 긴 구간에서 4%였어요.</p>'

  it('걱정 요소로 고른 요소면 부정 비율', () => {
    expect(render(['art', 'price'], ['story', 'art', 'price'])).toContain(NEGATIVE)
  })
  it('좋았으면 하는 요소로 골랐거나 고르지 않았으면 긍정 비율', () => {
    expect(render(['tech', 'price'], ['story', 'art', 'tech', 'price'])).toContain(POSITIVE)
    expect(render(['tech', 'price'], ['story', 'tech', 'price'])).toContain(POSITIVE)
  })
  it('선호도가 없으면(걱정 요소 없음) 긍정 비율', () => {
    expect(render(undefined, [])).toContain(POSITIVE)
    expect(render([], [])).toContain(POSITIVE)
  })
  it('다른 요소의 문장은 걱정 요소로 골라도 그대로다', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <DetailView appId={7} data={data()} mine={['story']} worried={['story']} selected="story" onSelect={noop} />
      </MemoryRouter>,
    )
    warn.mockRestore()
    expect(html).toContain('<p class="trendsay">긍정 비율은 플레이타임이 가장 짧은 구간에서 86%, 가장 긴 구간에서 30%로, 긴 구간일수록 낮았어요.</p>')
  })
})

describe('언급 비율 표(v3 644~649행)', () => {
  const binCounts = { story: story.bins, world: world.bins, control_combat: control.bins }
  const table = (over: Partial<Parameters<typeof ShareTable>[0]> = {}) =>
    renderToStaticMarkup(<ShareTable aspects={[story, world, control]} bins={BINS} binCounts={binCounts} mine={['story', 'world']} selected="story" onSelect={noop} {...over} />)

  it('머리줄: 구간 이름과 구간 리뷰 수(상세 분석 보완 2부터 앞에 짧은·중간·긴 구간)', () => {
    const text = textOf(table())
    expect(text).toContain('26시간 11분 미만리뷰 200건')
    expect(text).toContain('26시간 11분~49시간 8분리뷰 199건')
    expect(text).toContain('49시간 8분 이상리뷰 200건')
  })
  it('칸: 언급 비율(평가 건수 ÷ 구간 리뷰 수)과 평가 건수, 10%p씩 색 단계', () => {
    const html = table()
    // 28 ÷ 200 = 14%, 10 ÷ 199 = 5%, 10 ÷ 200 = 5%
    expect(html).toMatch(/class="scell s1"[^>]*><b>14%<\/b><small>28건<\/small>/)
    expect(html).toMatch(/class="scell s0"[^>]*><b>5%<\/b><small>10건<\/small>/)
    expect(html).toContain('title="스토리·세계관·캐릭터 · 26시간 11분 미만 · 언급 14% (평가 28건)"')
  })
  it('내가 고른 요소만 먼저, 전체 보기 단추로 15개를 편다', () => {
    const html = table()
    expect(textOf(html)).not.toContain('조작·전투')
    expect(html).toContain('aria-expanded="false"')
    expect(textOf(html)).toContain('전체 요소 보기')
    expect(textOf(html)).toContain('내가 고른 요소 2개')
  })
  it('고른 줄은 sel, 단추는 aria-pressed. 내 요소 표시', () => {
    const html = table()
    expect(html).toContain('class="srow sel"')
    expect(countOf(html, 'aria-pressed="true"')).toBe(1)
    expect(countOf(html, '내가 고른 요소</span>')).toBe(2)
  })
  it('선호도가 없으면 15개 전부(접는 단추 없음), 응답에 없는 요소는 —', () => {
    const html = table({ mine: [] })
    expect(textOf(html)).toContain('조작·전투')
    expect(textOf(html)).toContain('사운드·분위기———')
    expect(html).not.toContain('전체 요소 보기')
  })
  it('범례: 색만으로 구분하지 않게 글자를 함께 적는다', () => {
    const text = textOf(table())
    expect(text).toContain('언급 적음')
    expect(text).toContain('많음 (10%p씩, 예시 기준)')
  })
  it('리뷰 0건 구간은 이름 대신 "리뷰 없음", 칸은 —', () => {
    const empty = [BINS[0], bin('b2', 1571, 2948, 0), BINS[2]]
    const html = table({ bins: empty, binCounts: { story: [counts('b1', 24, 0, 4), counts('b2', 0, 0, 0), counts('b3', 3, 2, 5)] }, mine: ['story'] })
    expect(textOf(html)).toContain('리뷰 없음리뷰 0건')
    expect(html).toMatch(/class="scell none"[^>]*>—</)
  })
  it('건수가 맞지 않은 구간(null)은 —', () => {
    const html = table({ binCounts: { story: [null, counts('b2', 6, 1, 3), counts('b3', 3, 2, 5)] }, mine: ['story'] })
    expect(countOf(html, 'class="scell none"')).toBe(1)
  })
})

describe('긍정·부정 변화 그래프(v3 663~673행)', () => {
  const chart = (list: (AspectBinCounts | null)[], over: Partial<Parameters<typeof TrendChart>[0]> = {}) =>
    renderToStaticMarkup(<TrendChart name="스토리·세계관·캐릭터" bins={BINS} counts={list} rates={list.map((item) => (item ? binRate(item) : null))} openBin={null} onBin={noop} {...over} />)

  it('10건 이상인 구간마다 긍정·부정 점과 %를 그리고, 이웃 점끼리 잇는다', () => {
    const html = chart(story.bins)
    expect(countOf(html, 'class="pt pos"')).toBe(3)
    expect(countOf(html, 'class="pt neg"')).toBe(3)
    expect(countOf(html, 'class="ln pos"')).toBe(2)
    expect(countOf(html, 'class="ln neg"')).toBe(2)
    expect(textOf(html)).toContain('86%')
    expect(html).toContain('aria-label="스토리·세계관·캐릭터 플레이타임 구간별 긍정·부정 비율')
  })
  it('10건 미만 구간은 점·% 없이 "평가 N건"만, 그 구간을 건너 잇지 않는다', () => {
    const html = chart(world.bins)
    expect(countOf(html, 'class="pt pos"')).toBe(2)
    expect(countOf(html, 'class="ln pos"')).toBe(0)
    expect(textOf(html)).toContain('평가 9건 ›')
  })
  it('리뷰 0건 구간은 "리뷰 없음", 누를 수 없음', () => {
    const empty = [BINS[0], bin('b2', 1571, 2948, 0), BINS[2]]
    const html = chart([counts('b1', 24, 0, 4), counts('b2', 0, 0, 0), counts('b3', 3, 2, 5)], { bins: empty })
    expect(html).toContain('class="binhit none"')
    expect(countOf(html, 'role="button"')).toBe(2)
    expect(textOf(html)).toContain('리뷰 없음')
    expect(textOf(html)).toContain('평가 0건')
  })
  it('구간 단추는 키보드로 누를 수 있고, 연 구간은 on + aria-pressed', () => {
    const html = chart(story.bins, { openBin: 'b2' })
    expect(countOf(html, 'tabindex="0"')).toBe(3)
    expect(html).toMatch(/class="binhit on"[^>]*aria-pressed="true"/)
    // 상세 분석 보완 2: 보이는 이름('중간 구간')이 단추 이름에도 들어간다
    expect(html).toContain('aria-label="중간 구간 26시간 11분~49시간 8분 평가 10건 리뷰 보기"')
  })
  it('긴 구간 이름은 두 줄로 나눈다(옆 구간 글자와 겹치지 않게)', () => {
    const html = chart(story.bins)
    expect(html).toContain('<tspan')
    expect(textOf(html)).toContain('26시간 11분~49시간 8분')
  })
})

describe('구간 리뷰 옆창(v3 676~685행)', () => {
  function review(id: string, over: Partial<ReviewItem> = {}): ReviewItem {
    return { review_id: id, aspect_id: 'story', sentiment: 'positive', bin_id: 'b2', text: `리뷰 ${id} 본문이에요`, evidence: [], playtime_at_review_minutes: 2000, created_at: '2026-11-20T10:00:00+09:00', helpful_votes: 12, steam_recommended: true, ...over }
  }
  function ready(ids: string[], total: number): ReviewListState {
    const page: ReviewPage = {
      total,
      page: 1,
      page_size: 20,
      analysis_status: 'ready',
      last_published_at: null,
      counts: { sentiment: { positive: 20, neutral: 4, negative: 6, info: 3 }, recommended: { recommended: 25, not_recommended: 5 } },
      items: ids.map((id) => review(id)),
    }
    return reviewListReducer(loadingState('k'), { type: 'loaded', key: 'k', page: 1, pageSize: 20, data: page })
  }
  const view = (props: Partial<Parameters<typeof BinReviewsView>[0]> = {}) =>
    renderToStaticMarkup(<BinReviewsView binLabel="26시간 11분~49시간 8분" name="스토리·세계관·캐릭터" state={ready(['1', '2'], 30)} sentiment="all" onSentiment={noop} onClose={noop} onMore={noop} onRetry={noop} {...props} />)

  it('구간 이름, 요소 평가 수(서버 counts), 도움된 순, 닫기 단추', () => {
    const html = view()
    const text = textOf(html)
    expect(text).toContain('26시간 11분~49시간 8분')
    expect(text).toContain('스토리·세계관·캐릭터 평가 30건 · 도움된 순')
    expect(html).toContain('aria-label="리뷰 창 닫기"')
  })
  it('감성 칩: 전체·긍정·부정·보통 순서, 옆 숫자는 서버 값', () => {
    const text = textOf(view())
    expect(text).toContain('전체 30긍정 20부정 6보통 4')
  })
  it('받은 리뷰와 더 보기(전체 30건 중 2건)', () => {
    const html = view()
    expect(textOf(html)).toContain('리뷰 1 본문이에요')
    expect(html).toContain('class="morereviews"')
  })
  it('불러오는 중·실패·빈 목록', () => {
    expect(textOf(view({ state: loadingState('k') }))).toContain('불러오는 중이에요')
    const failed: ReviewListState = { key: 'k', status: 'error', message: '연결하지 못했어요', retryable: true }
    expect(textOf(view({ state: failed }))).toContain('다시 시도')
    expect(textOf(view({ state: ready([], 0) }))).toContain('이 조건에 맞는 리뷰가 없어요.')
  })
})

describe("'i' 설명 단추", () => {
  it('처음엔 닫혀 있고, 단추가 설명 글을 가리킨다', () => {
    const html = renderToStaticMarkup(
      <InfoTip level={3} title="제목" label="제목 설명" id="note1">
        설명 글
      </InfoTip>,
    )
    expect(html).toContain('aria-expanded="false"')
    expect(html).toContain('aria-controls="note1"')
    expect(html).toMatch(/id="note1" hidden/)
  })
})

describe("상세 분석의 '리뷰 보기 →'로 들어오면 리뷰 전체보기를 편 채로", () => {
  it('initialOpen이면 펼친 채, 아니면 접힌 채', () => {
    expect(renderToStaticMarkup(<AspectReviews appId={7} aspect={story} initialOpen />)).toContain('id="allReviewBody"')
    expect(renderToStaticMarkup(<AspectReviews appId={7} aspect={story} />)).not.toContain('id="allReviewBody"')
  })
})
