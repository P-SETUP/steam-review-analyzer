import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import type { AnalysisAspect, Caution, GameDetail, RecommendationItem, Strength } from '../api/types'
import { SplitBar } from '../components/charts/SplitBar'
import type { AspectId } from '../constants/aspects'
import { AspectOverview } from './AspectsPage'
import { RecommendationResults } from './RecommendationPage'
import { Overall } from './SummaryPage'
import { GameHero } from './summary/GameHero'

// 정적 렌더링으로 화면 조각의 글자를 본다(브라우저 동작은 따로 확인한다). 값은 명세 예시를 바탕으로 FE가 채웠다.

function aspect(positive: number, neutral: number, negative: number, summary: string | null = null): AnalysisAspect {
  const overall = { positive_count: positive, neutral_count: neutral, negative_count: negative, evaluated_count: positive + neutral + negative, info_count: 0 }
  return { aspect_id: 'story', playtime_median_minutes: null, overall, bins: [], summary, tags: summary ? { positive: ['#몰입감'], negative: [] } : null }
}

const render = (a: AnalysisAspect) => renderToStaticMarkup(<AspectOverview aspect={a} />)
/** 1~9건의 안내와 빈 회색 막대(2026-12-14 FE 담당자 요청) */
const BAR_FROM = '막대그래프는 평가 10건 이상부터 제공해요.'
const EMPTY_BAR = '<div class="bar vbar emptybar" aria-hidden="true"></div>'

describe('요소별 평가 위쪽: 건수별 표시 (명세 1-5절)', () => {
  it('0건: 평가 없음. 비율·막대·요약 없음', () => {
    const html = render(aspect(0, 0, 0))
    expect(html).toContain('평가 없음')
    expect(html).toContain('평가 0건')
    expect(html).not.toContain('%')
    expect(html).not.toContain('vbar')
    expect(html).not.toContain('리뷰 요약')
  })

  // 아래 9건·10건·29건 테스트와 '요약 자리 보완'의 D는 2026-12-13 팀 결정(명세 v0.3.1 1-5절: 요약 3건, 태그 10건)으로 기대값을 바꿨다.
  // 이전(요약·해시태그 공통 30건): 9건은 서버가 요약을 줘도 숨김, 10~29건은 "요약을 만들기엔 리뷰가 적어요" 안내, 29건은 서버가 줘도 숨김.
  // 비율·막대·판정이 10건부터인 것, 건수 줄, 요약을 지어내지 않는 것은 그대로 본다. 새 기준의 경계는 summaryTagsCriteria.test.tsx에 있다
  // 같은 날 FE 담당자 결정으로 안내 문구만 바꿨다: 3~9건 "이 요소의 평가는 N건이에요. 비율은 10건부터 표시해요.", 요약만 비어 있을 때 "아직 이 요소의 리뷰 요약이 없어요."
  // 2026-12-14 FE 담당자 요청으로 바뀐 요구사항: 1~9건은 안내를 "막대그래프는 평가 10건 이상부터 제공해요." 하나로 합치고(이전 두 문구와 '표본이 부족해서 평가하기 어려워요' 삭제),
  // 10건 이상과 같은 자리·크기의 빈 회색 막대(색 칸·50% 선 없음)를 둔다. 이전의 '막대 없음(vbar 없음)' 단언은 '실제 색 막대(class="bar vbar") 없음 + 빈 막대 있음'으로 바꿨다
  it('9건: 비율·색 막대·판정·태그는 없고 빈 회색 막대와 건수만. 서버가 요약을 줬으면 요약은 보인다', () => {
    const html = render(aspect(5, 2, 2, '서버가 준 9건 요약'))
    expect(html).toContain('긍정 5건 · 보통 2건 · 부정 2건')
    expect(html).not.toContain('%')
    expect(html).not.toContain('class="bar vbar"')
    expect(html).toContain(EMPTY_BAR)
    expect(html).not.toContain('class="half"')
    expect(html).not.toMatch(/우세해요|비슷비슷해요|압도적/)
    expect(html).toContain('리뷰 요약')
    expect(html).toContain('서버가 준 9건 요약')
    expect(html).not.toContain('#몰입감')
    expect(html).toContain(BAR_FROM)
    expect(html).not.toContain('이 요소의 평가는')
    expect(html).not.toContain('비율은 10건부터 표시해요.')
    expect(html).not.toContain('표본이 부족해서 평가하기 어려워요')
    // 안내 문장은 빈 막대보다 위, 건수 줄은 아래
    expect(html.indexOf(BAR_FROM)).toBeLessThan(html.indexOf(EMPTY_BAR))
    expect(html.indexOf(EMPTY_BAR)).toBeLessThan(html.indexOf('긍정 5건 · 보통 2건 · 부정 2건'))
  })

  it('1~2건: 9건과 같은 안내 하나, 빈 회색 막대, 건수. 서버가 요약을 줘도 요약 자리가 없다', () => {
    const html = render(aspect(1, 0, 1, '서버가 잘못 준 요약'))
    expect(html).toContain(BAR_FROM)
    expect(html).not.toContain('표본이 부족해서 평가하기 어려워요')
    expect(html).toContain('긍정 1건 · 보통 0건 · 부정 1건')
    expect(html).not.toContain('%')
    expect(html).not.toContain('class="bar vbar"')
    expect(html).toContain(EMPTY_BAR)
    expect(html).not.toContain('리뷰 요약')
    expect(html).not.toContain('서버가 잘못 준 요약')
  })

  it('10건: 비율·막대·판정이 나온다. 서버가 요약을 주지 않았으면 리뷰가 적어서라고 하지 않는다', () => {
    // 긍정 5·보통 2·부정 3: 차이 20%p라 '우세'(10 이상 40 미만)
    const html = render(aspect(5, 2, 3))
    expect(html).toContain('vbar')
    expect(html).toContain('class="half"')
    expect(html).not.toContain('emptybar')
    expect(html).not.toContain(BAR_FROM)
    expect(html).toContain('50<small>%</small>')
    expect(html).toContain('긍정이 우세해요')
    expect(html).toContain('20%p 차이')
    expect(html).not.toContain('요약을 만들기엔 리뷰가 적어요')
    expect(html).toContain('아직 이 요소의 리뷰 요약이 없어요.')
    expect(html).not.toContain('제공할 수 없')
  })

  it('29건: 10건과 같다', () => {
    const html = render(aspect(20, 4, 5))
    expect(html).toContain('vbar')
    expect(html).not.toContain('요약을 만들기엔 리뷰가 적어요')
    expect(html).toContain('아직 이 요소의 리뷰 요약이 없어요.')
    expect(html).not.toContain('제공할 수 없')
  })

  it('30건: 서버가 준 요약과 해시태그를 그대로 보인다', () => {
    const html = render(aspect(20, 5, 5, '[예시 요약] 스토리 요약'))
    expect(html).toContain('[예시 요약] 스토리 요약')
    expect(html).toContain('#몰입감')
    expect(html).not.toContain('요약을 만들기엔 리뷰가 적어요')
  })
})

describe('요약 자리 보완 (2단계 보완 C·D)', () => {
  it('29건에서도 서버가 준 요약·해시태그를 그대로 보인다(D의 기준이 30건에서 요약 3건·태그 10건으로 바뀜)', () => {
    const html = render(aspect(20, 4, 5, '[예시 요약] 29건 요약'))
    expect(html).toContain('[예시 요약] 29건 요약')
    expect(html).toContain('#몰입감')
    expect(html).not.toContain('요약을 만들기엔 리뷰가 적어요')
  })

  it('30건 이상인데 요약이 null이면 리뷰가 적다고 하지 않고 요약이 없다는 사실만 적는다(C)', () => {
    const html = render(aspect(20, 5, 5))
    expect(html).toContain('아직 이 요소의 리뷰 요약이 없어요.')
    expect(html).not.toContain('제공할 수 없')
    expect(html).not.toContain('리뷰가 적어요')
    expect(html).not.toContain('건 이상 모이면 리뷰 요약을')
  })
})

describe('건수가 맞지 않는 응답 (2단계 보완 G)', () => {
  it('평가 건수가 세 감성의 합과 다르면 비율·막대·건수 대신 안내만 보인다', () => {
    const bad = aspect(30, 10, 22)
    const html = render({ ...bad, overall: { ...bad.overall, evaluated_count: 50 } })
    expect(html).toContain('현재 평가 정보를 표시할 수 없어요.')
    expect(html).not.toContain('%')
    expect(html).not.toContain('vbar')
    expect(html).not.toContain('평가 50건')
  })
})

describe('막대는 반올림 전 몫으로 그린다', () => {
  it('1/3은 33.33…%로 그리고 숫자는 그리지 않는다', () => {
    const html = renderToStaticMarkup(<SplitBar shares={{ positive: 1 / 3, neutral: 1 / 3, negative: 1 / 3 }} label="막대" />)
    expect(html).toContain(`width:${(1 / 3) * 100}%`)
    expect(html).not.toContain('>33')
  })

  it('보통도 실제 몫으로 그리고 0인 칸은 그리지 않는다(2단계 보완 E)', () => {
    const three = renderToStaticMarkup(<SplitBar shares={{ positive: 0.5, neutral: 0.2, negative: 0.3 }} label="막대" />)
    expect(three.match(/<i /g)).toHaveLength(3)
    expect(three).toContain('width:20%')
    const onlyPositive = renderToStaticMarkup(<SplitBar shares={{ positive: 1, neutral: 0, negative: 0 }} label="막대" />)
    expect(onlyPositive.match(/<i /g)).toHaveLength(1)
    expect(onlyPositive).toContain('width:100%')
    const noNeutral = renderToStaticMarkup(<SplitBar shares={{ positive: 0.5, neutral: 0, negative: 0.5 }} label="막대" />)
    expect(noNeutral.match(/<i /g)).toHaveLength(2)
    expect(noNeutral).not.toContain('width:0%')
  })
})

function strength(aspect_id: string, positive_count: number, evaluated_count: number): Strength {
  return { aspect_id: aspect_id as AspectId, positive_count, evaluated_count, playtime_median_minutes: null, summary: `${aspect_id} 요약`, representative_review: null }
}
function caution(aspect_id: string, negative_count: number, evaluated_count: number): Caution {
  return { aspect_id: aspect_id as AspectId, negative_count, evaluated_count, playtime_median_minutes: null, summary: null, representative_review: null }
}
const overall = (linked: boolean, strengths: Strength[], cautions: Caution[] = [caution('tech', 20, 40)]) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <Overall appId={1} linked={linked} strengths={strengths} cautions={cautions} mine={[]} />
    </MemoryRouter>,
  )

describe('이 게임 전체로 보면 (2단계 보완 B·G·H)', () => {
  it('분석 완료면 요소마다 요소별 평가로 가는 링크와 장단점 전체 보기가 있다', () => {
    const html = overall(true, [strength('story', 30, 40)])
    expect(html).toContain('href="/games/1/aspects?aspect=story"')
    expect(html).toContain('장단점 전체 보기')
  })

  it('분석이 끝나지 않았으면(overall_only) 받은 대로 보이되 링크와 장단점 전체 보기는 없다(B)', () => {
    const html = overall(false, [strength('story', 30, 40)])
    expect(html).toContain('스토리·세계관·캐릭터')
    expect(html).toContain('story 요약')
    expect(html).not.toContain('href=')
    expect(html).not.toContain('장단점 전체 보기')
  })

  it('모르는 요소 id는 빼고 나머지는 보인다(H)', () => {
    const html = overall(true, [strength('romance', 30, 40), strength('story', 30, 40)])
    expect(html).not.toContain('romance')
    expect(html).toContain('스토리·세계관·캐릭터')
  })

  it('받은 요소가 모두 모르는 id면 해당 요소가 없다고 하지 않고 표시가 어렵다고 적는다(H)', () => {
    const html = overall(true, [strength('romance', 30, 40)])
    expect(html).not.toContain('여기에 해당하는 요소가 없어요')
    expect(html).toContain('현재 평가 정보를 표시할 수 없어요.')
  })

  it('한쪽 건수가 평가 건수보다 크거나 정수가 아니면 그 줄의 건수 대신 안내를 보인다(G)', () => {
    const html = overall(true, [strength('story', 45, 40), strength('art', 30, 40)])
    expect(html).toContain('현재 평가 정보를 표시할 수 없어요.')
    expect(html).not.toContain('45')
    expect(html).toContain('긍정 75%')
  })
})

const detail = (requirements: unknown): GameDetail => ({
  app_id: 1,
  analysis_status: 'ready',
  last_published_at: null,
  name_ko: '게임',
  name_en: 'Game',
  image_url: '',
  genres: [],
  play_modes: [],
  price: { is_free: true, amount: 0, currency: 'KRW' },
  korean_supported: true,
  gamepad_support: false,
  requirements: requirements as GameDetail['requirements'],
  headline: null,
  description: null,
  stats_sample: null,
  reference_update: null,
  steam_score: null,
  strengths: null,
  cautions: null,
})

// 장르·플레이 방식이 빈 목록이어도 '정보 없음'이 나오므로(GameHero.tsx 53행) 전체 글자 수를 세지 않고 사양 칸만 꺼내 본다
const heroHtml = (requirements: unknown) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <GameHero game={detail(requirements)} />
    </MemoryRouter>,
  )
const specOf = (html: string, term: '최소 사양' | '권장 사양') => html.match(new RegExp(`<dt>${term}</dt><dd>(.*?)</dd>`))?.[1]

describe('시스템 사양이 없을 때 (2단계 보완 F)', () => {
  it('requirements가 null이거나 없어도 화면이 깨지지 않고 두 칸 모두 정보 없음을 적는다', () => {
    for (const requirements of [null, undefined]) {
      const html = heroHtml(requirements)
      expect(specOf(html, '최소 사양')).toBe('정보 없음')
      expect(specOf(html, '권장 사양')).toBe('정보 없음')
    }
  })

  it('한쪽만 없거나 빈 글자면 그쪽만 정보 없음이다', () => {
    const html = heroHtml({ minimum: 'OS: Windows 10', recommended: '' })
    expect(specOf(html, '최소 사양')).toBe('OS: Windows 10')
    expect(specOf(html, '권장 사양')).toBe('정보 없음')
    const onlyRecommended = heroHtml({ recommended: 'OS: Windows 11' })
    expect(specOf(onlyRecommended, '최소 사양')).toBe('정보 없음')
    expect(specOf(onlyRecommended, '권장 사양')).toBe('OS: Windows 11')
  })
})

function item(app_id: number, rank: number | null, score: number | null, extra: Partial<RecommendationItem> = {}): RecommendationItem {
  return {
    app_id,
    analysis_status: 'ready',
    last_published_at: null,
    name_ko: `게임${app_id}`,
    name_en: `Game ${app_id}`,
    image_url: '',
    price: { is_free: false, amount: 64800, currency: 'KRW' },
    genres: ['액션'],
    play_modes: ['싱글플레이'],
    rank,
    score,
    aspects: [],
    ...extra,
  }
}

const list = [item(11, 1, 71.4), item(12, 2, 58), item(13, 3, 40.25), item(14, 4, 12.3), item(15, 5, 1), item(16, null, null, { analysis_status: 'not_analyzed', aspects: null })]
const results = (query: string, showAll: boolean, items = list) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <RecommendationResults items={items} query={query} showAll={showAll} onToggle={() => {}} />
    </MemoryRouter>,
  )
const order = (html: string) => [...html.matchAll(/href="\/games\/(\d+)"/g)].map((m) => Number(m[1]))

describe('추천 목록 (명세 3-1절: 서버 순위·점수·순서 그대로)', () => {
  it('처음에는 4개만, 더 보기를 펴면 전부. 순서는 서버 순서', () => {
    expect(order(results('', false))).toEqual([11, 12, 13, 14])
    expect(order(results('', true))).toEqual([11, 12, 13, 14, 15, 16])
    expect(results('', false)).toContain('4 / 6개 게임 표시')
  })

  it('점수는 서버 값을 소수 첫째 자리로 적는다', () => {
    const html = results('', true)
    expect(html).toContain('추천 1위')
    expect(html).toContain('<b>71.4</b>')
    expect(html).toContain('<b>58.0</b>')
  })

  it('순위·점수가 null인 게임은 따로 묶고 점수를 적지 않는다', () => {
    const html = results('게임16', true)
    expect(html).toContain('순위 없음')
    expect(html).toContain('점수를 내지 못한 게임')
    expect(html).toContain('아직 분석하지 않은 게임이에요')
    expect(html).not.toContain('추천 점수 <b>')
  })

  it('검색해도 순위를 다시 매기지 않는다', () => {
    const html = results('게임13', false)
    expect(order(html)).toEqual([13])
    expect(html).toContain('추천 3위')
  })

  it('검색 결과가 없으면 안내, 받은 목록이 비면 다른 안내', () => {
    expect(results('없는 이름', false)).toContain('검색 결과가 없어요')
    expect(results('', false, [])).toContain('추천할 게임이 없어요')
  })

  it('영문 이름은 이미지 주소가 없을 때만 보인다(이미지와 겹치지 않음)', () => {
    const noImage = results('게임11', false)
    expect(noImage).toContain('<span class="rfb">Game 11</span>')
    expect(noImage).not.toContain('<img')
    const withImage = results('게임11', false, [item(11, 1, 71.4, { image_url: 'https://example.test/11.jpg' })])
    expect(withImage).toContain('<img')
    expect(withImage).not.toContain('class="rfb"')
  })
})
