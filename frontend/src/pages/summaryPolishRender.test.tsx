import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import type { AnalysisAspect, AspectTags, GameDetail, RecommendationItem, SteamScore } from '../api/types'
import type { AspectId } from '../constants/aspects'
import { RecommendationResults } from './RecommendationPage'
import { GameHero } from './summary/GameHero'
import { MyCriteriaView } from './summary/MyCriteria'

// 게임 요약 보완(2026-12-13 FE 담당자):
// 요소 카드의 원 그래프 오른쪽에 서버 요약·태그, 영어 제목 옆에 추천 순위·점수, 게임 정보 자리에 Steam 추천율.
// 정적 렌더링으로 글자와 구조를 본다. 클릭·이동·화면 너비는 브라우저 검사에서 따로 본다. 값은 FE가 지어낸 시험용이다.

function aspect(id: AspectId, positive: number, neutral: number, negative: number, summary: string | null = null, tags: AspectTags | null = null): AnalysisAspect {
  const overall = { positive_count: positive, neutral_count: neutral, negative_count: negative, evaluated_count: positive + neutral + negative, info_count: 0 }
  return { aspect_id: id, playtime_median_minutes: null, overall, bins: [], summary, tags }
}

const prefs = { positive: ['story', 'control_combat'] as [AspectId, AspectId], negative: ['difficulty', 'rules'] as [AspectId, AspectId] }
const textOf = (html: string) => html.replace(/<[^>]+>/g, '')
const renderMine = (aspects: AnalysisAspect[]) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <MyCriteriaView appId={7} preferences={prefs} aspects={aspects} />
    </MemoryRouter>,
  )
/** 한 요소의 카드(<a …>부터 </a>까지)만 자른다 */
const cardOf = (html: string, id: AspectId) => {
  const start = html.lastIndexOf('<a ', html.indexOf(`aspect=${id}"`))
  return html.slice(start, html.indexOf('</a>', start) + 4)
}

const base = [
  aspect('story', 146, 2, 11, '[시험] 이야기를 좋아하는 리뷰가 많아요.', { positive: ['#재해석', '#직관적서사'], negative: ['#설명식전개'] }),
  aspect('control_combat', 45, 3, 65, '[시험] 손맛은 좋지만 조작이 답답하다는 의견이 있어요.', { positive: ['#손맛'], negative: ['#구르기판정', '#공격패턴'] }),
  aspect('difficulty', 20, 4, 5), // 29건: 요약 없음
  aspect('rules', 5, 0, 4), // 9건
]

describe('요소 카드: 왼쪽 원 그래프, 오른쪽 서버 요약과 태그, 아래 평가 건수', () => {
  const html = renderMine(base)

  it('중요하게 보는 요소 2장, 구매할 때 걱정하는 요소 2장으로 나눈다', () => {
    const at = ['중요하게 보는 요소</h2>', 'aspect=story"', 'aspect=control_combat"', '구매할 때 걱정하는 요소</h2>', 'aspect=difficulty"', 'aspect=rules"'].map((part) => html.indexOf(part))
    expect(at.every((i) => i >= 0)).toBe(true)
    expect(at).toEqual([...at].sort((a, b) => a - b))
    expect(html.match(/class="card jump withdonut/g)).toHaveLength(4)
  })

  it('카드 안 순서: 원 그래프 → 요약 → 태그 → 평가 건수 줄', () => {
    const card = cardOf(html, 'story')
    const at = ['class="donut"', 'class="rsum"', '[시험] 이야기를 좋아하는 리뷰가 많아요.', 'class="rtags"', 'class="cardfoot"'].map((part) => card.indexOf(part))
    expect(at.every((i) => i >= 0)).toBe(true)
    expect(at).toEqual([...at].sort((a, b) => a - b))
    // 원 그래프와 요약은 같은 줄(cardbody) 안에 있다
    expect(card).toMatch(/<span class="cardbody"><svg class="donut"[\s\S]*<\/svg><span class="rsum">/)
    expect(textOf(card)).toContain('평가 159건 · 긍정 146 · 부정 11 · 근거 리뷰 보기')
  })

  it('요약과 태그는 서버 값 그대로다. 긍정 태그 먼저, 부정 태그 다음', () => {
    const card = cardOf(html, 'control_combat')
    expect(textOf(card)).toContain('[시험] 손맛은 좋지만 조작이 답답하다는 의견이 있어요.')
    expect(card).toContain('<span class="pos">#손맛</span>')
    expect(card).toContain('<span class="neg">#구르기판정</span>')
    expect(card).toContain('<span class="neg">#공격패턴</span>')
    expect(card.indexOf('#손맛')).toBeLessThan(card.indexOf('#구르기판정'))
  })

  it('원 그래프는 그대로다: 선호 요소는 많은 쪽, 걱정 요소는 부정 비율', () => {
    expect(cardOf(html, 'story')).toContain('aria-label="긍정 146건, 평가 159건"')
    expect(cardOf(html, 'control_combat')).toContain('aria-label="부정 65건, 평가 113건"')
    expect(cardOf(html, 'difficulty')).toContain('aria-label="부정 5건, 평가 29건"')
  })

  it('카드 전체가 그 요소의 요소별 평가(근거 리뷰)로 가는 링크다. 태그는 단추도 링크도 아니다', () => {
    const hrefs = [...html.matchAll(/<a class="card[^"]*"[^>]*href="([^"]+)"/g)].map((m) => m[1])
    expect(hrefs).toEqual(['/games/7/aspects?aspect=story', '/games/7/aspects?aspect=control_combat', '/games/7/aspects?aspect=difficulty', '/games/7/aspects?aspect=rules'])
    const card = cardOf(html, 'story')
    expect(card.match(/<a /g)).toHaveLength(1)
    expect(card).not.toContain('<button')
  })

  it('색으로만 구분하지 않는다: 태그 묶음에 화면 읽기용 이름이 있다', () => {
    const card = cardOf(html, 'control_combat')
    expect(card).toContain('<span class="sr-only">좋게 본 점: </span>')
    expect(card).toContain('<span class="sr-only">아쉽게 본 점: </span>')
  })

  it('태그가 한쪽만 있으면 그쪽만, 둘 다 없으면 태그 줄이 없다', () => {
    const onlyPos = cardOf(renderMine([aspect('story', 61, 1, 2, '[시험] 요약', { positive: ['#OST'], negative: [] })]), 'story')
    expect(onlyPos).toContain('#OST')
    expect(onlyPos).not.toContain('아쉽게 본 점')
    const none = cardOf(renderMine([aspect('story', 61, 1, 2, '[시험] 요약', { positive: [], negative: [] })]), 'story')
    expect(none).not.toContain('rtags')
    const nullTags = cardOf(renderMine([aspect('story', 61, 1, 2, '[시험] 요약', null)]), 'story')
    expect(nullTags).toContain('[시험] 요약')
    expect(nullTags).not.toContain('rtags')
  })

  it('서버 글자에 꺾쇠가 있어도 글자로만 나온다. 배열이 아니거나 글자가 아닌 태그는 쓰지 않는다', () => {
    const tagged = cardOf(renderMine([aspect('story', 61, 1, 2, '<b>굵게</b>', { positive: ['<img src=x>'], negative: [3, '', '#남는태그'] } as unknown as AspectTags)]), 'story')
    expect(tagged).toContain('&lt;b&gt;굵게&lt;/b&gt;')
    expect(tagged).toContain('<span class="pos">&lt;img src=x&gt;</span>')
    expect(tagged.match(/<span class="neg">([^<]*)</g)).toEqual(['<span class="neg">#남는태그<'])
    const weird = cardOf(renderMine([aspect('story', 61, 1, 2, '[시험] 요약', { positive: '#글자', negative: null } as unknown as AspectTags)]), 'story')
    expect(weird).not.toContain('rtags')
  })
})

// 2026-12-13 FE 담당자 결정(요약이 없는 카드의 안내 문구): 요약이 보이지 않는 이유를 "리뷰가 적어서 만들지 못했다"고 단정하지 않는다.
//  - 0건: "아직 이 요소를 평가한 리뷰가 없어요."를 한 번만
//  - 1~29건(FE 표시 기준으로 요약을 숨김): "평가 30건부터 요약을 보여줘요."
//  - 30건 이상인데 서버 요약이 없음: 판정 문구와 평가 건수만. 이유를 추측하는 문구를 적지 않는다
// 이 묶음의 이전 단언("리뷰가 아직 적어서 요약은 만들지 못했어요.", "현재 리뷰 요약을 제공할 수 없어요.", 9건에 요약 안내 없음)은 이 결정에 맞춰 바꿨다.
//
// 2026-12-13 팀 결정(명세 v0.3.1 1-5절: 요약 3건, 태그 10건)으로 아래 '10~29건'·'1~9건' 두 테스트의 기대값을 다시 바꿨다.
//  - 이전: 10~29건은 서버가 요약·태그를 줘도 숨기고 "평가 30건부터 요약을 보여줘요."를 한 번, 1~9건도 같은 안내를 한 번
//  - 지금: 3건 이상은 서버가 준 요약을 보이고(태그는 10건부터), 요약 기준 안내는 1~2건에만 "평가 3건부터 요약을 보여줘요."로 한 번.
//    3건 이상인데 서버 요약이 없으면 안내를 적지 않는다(이유를 알 수 없다)
//  판정 문구·건수·원 그래프, 0건, 30건 이상 null, '만들지 못했다고 적지 않는다'는 그대로 본다. 새 기준의 경계는 summaryTagsCriteria.test.tsx에 있다
const SUMMARY_FROM = '평가 3건부터 요약을 보여줘요.'
const NO_REVIEWS = '아직 이 요소를 평가한 리뷰가 없어요.'
const count = (text: string, part: string) => text.split(part).length - 1

describe('요약이 없는 카드: 요약을 지어내지 않고, 없는 이유도 추측하지 않는다', () => {
  it('10~29건: 서버가 준 요약·태그를 그대로 보인다. 서버가 주지 않았으면 판정 문구·건수만 보이고 요약 안내는 없다', () => {
    const card = cardOf(renderMine([aspect('story', 20, 4, 5, '[시험] 29건 요약', { positive: ['#몰입감'], negative: [] })]), 'story')
    const text = textOf(card)
    expect(text).toContain('[시험] 29건 요약')
    expect(text).toContain('#몰입감')
    expect(text).not.toContain('30건')
    expect(count(text, '요약을 보여줘요')).toBe(0)
    expect(card).toContain('aria-label="긍정 20건, 평가 29건"')
    // 서버가 요약을 주지 않은 29건·10건: 판정 문구와 건수만
    const none29 = cardOf(renderMine([aspect('story', 20, 4, 5)]), 'story')
    expect(textOf(none29)).toContain('기대해도 좋아요')
    expect(textOf(none29)).toContain('29건 중 20건이 긍정')
    expect(none29).toContain('aria-label="긍정 20건, 평가 29건"')
    expect(count(textOf(none29), '요약')).toBe(0)
    expect(count(textOf(cardOf(renderMine([aspect('story', 3, 3, 4)]), 'story')), '요약')).toBe(0)
  })

  it('1~9건: 기존 표시(비율 없음) 그대로. 요약 기준 안내는 1~2건에만 "평가 3건부터 요약을 보여줘요."로 적는다', () => {
    const few = cardOf(renderMine(base), 'rules')
    expect(textOf(few)).toContain('아직 리뷰가 적어요')
    expect(textOf(few)).toContain('이 요소를 평가한 리뷰가 9건뿐이에요.')
    expect(few).toContain('aria-label="평가 9건, 리뷰 적음"')
    expect(few).not.toContain('%')
    // 9건인데 서버 요약이 없음: 요약 안내를 적지 않는다
    expect(count(textOf(few), '요약')).toBe(0)
    // 1건: 서버가 요약을 줘도 보이지 않고 요약 기준을 한 번 적는다
    const one = textOf(cardOf(renderMine([aspect('story', 1, 0, 0, '[시험] 1건 요약')]), 'story'))
    expect(one).not.toContain('[시험] 1건 요약')
    expect(count(one, SUMMARY_FROM)).toBe(1)
    expect(one).not.toContain('30건')
  })

  it('30건 이상인데 요약이 null이면 판정 문구와 평가 건수만 보인다. 이유를 적지 않는다', () => {
    for (const [p, u, g, basis] of [[55, 3, 4, '62건 중 55건이 긍정'], [20, 5, 5, '30건 중 20건이 긍정']] as const) {
      const card = cardOf(renderMine([aspect('story', p, u, g)]), 'story')
      const text = textOf(card)
      expect(text).toContain('기대해도 좋아요')
      expect(text).toContain(basis)
      expect(text).toContain(`평가 ${p + u + g}건 · 긍정 ${p} · 부정 ${g} · 근거 리뷰 보기`)
      expect(text).not.toContain('요약')
      expect(text).not.toContain('리뷰가 아직 적어서')
      expect(text).not.toContain('제공할 수 없어요')
      expect(card).not.toContain('nosum')
    }
  })

  it('0건: "아직 이 요소를 평가한 리뷰가 없어요."를 한 번만 적는다(요약 안내·비율 없음)', () => {
    const none = cardOf(renderMine([aspect('story', 0, 0, 0, '[시험] 0건 요약')]), 'story')
    const text = textOf(none)
    expect(text).toContain('평가 없음')
    expect(count(text, NO_REVIEWS)).toBe(1)
    expect(count(text, '리뷰가 없어요')).toBe(1)
    // 원 그래프 오른쪽에는 이 문장 하나만 둔다('평가 없음' 제목을 겹쳐 적지 않는다. '평가 없음'은 원 그래프 안에만 있다)
    expect(none).toContain(`<span class="csum few"><b>${NO_REVIEWS}</b></span>`)
    expect(count(text, '평가 없음')).toBe(1)
    expect(text).not.toContain('리뷰가 아직 없어요')
    expect(text).not.toContain('[시험] 0건 요약')
    expect(text).not.toContain('요약')
    expect(none).not.toContain('%')
    expect(text).toContain('평가 0건 · 요소별 평가 보기')
  })

  it('어느 경우에도 "리뷰가 적어서 요약을 만들지 못했다"고 적지 않는다', () => {
    const all = [aspect('story', 0, 0, 0), aspect('control_combat', 5, 0, 4), aspect('difficulty', 20, 4, 5), aspect('rules', 55, 3, 4)]
    const text = textOf(renderMine(all))
    expect(text).not.toContain('만들지 못했어요')
    expect(text).not.toContain('제공할 수 없어요')
  })

  it('건수가 맞지 않는 요소는 요약도 보이지 않고 안내만', () => {
    const broken = aspect('story', 55, 3, 4, '[시험] 요약', { positive: ['#태그'], negative: [] })
    broken.overall.evaluated_count = 70
    const card = cardOf(renderMine([broken]), 'story')
    expect(textOf(card)).toContain('현재 평가 정보를 표시할 수 없어요')
    expect(card).not.toContain('[시험] 요약')
    expect(card).not.toContain('#태그')
  })
})

const detail = (extra: Partial<GameDetail> = {}): GameDetail => ({
  app_id: 1627720,
  analysis_status: 'ready',
  last_published_at: null,
  name_ko: 'P의 거짓',
  name_en: 'Lies of P',
  image_url: '',
  genres: ['액션', 'RPG'],
  play_modes: [],
  price: { is_free: false, amount: 64800, currency: 'KRW' },
  korean_supported: true,
  gamepad_support: true,
  requirements: { minimum: '', recommended: null },
  headline: null,
  description: null,
  stats_sample: null,
  reference_update: null,
  steam_score: null,
  strengths: null,
  cautions: null,
  ...extra,
})
const hero = (props: Omit<Parameters<typeof GameHero>[0], 'game'> & { game?: GameDetail } = {}) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <GameHero game={detail()} {...props} />
    </MemoryRouter>,
  )
const listItem = (rank: number | null, score: number | null): RecommendationItem => ({
  app_id: 1627720,
  analysis_status: 'ready',
  last_published_at: null,
  name_ko: 'P의 거짓',
  name_en: 'Lies of P',
  image_url: '',
  price: { is_free: false, amount: 64800, currency: 'KRW' },
  genres: [],
  play_modes: [],
  rank,
  score,
  aspects: [],
})
/** 추천 목록 카드의 순위·점수 줄(.rtop 안쪽) */
const listRankLine = (rank: number | null, score: number | null) => {
  const html = renderToStaticMarkup(
    <MemoryRouter>
      <RecommendationResults items={[listItem(rank, score)]} query="" showAll={false} onToggle={() => {}} />
    </MemoryRouter>,
  )
  return html.match(/<div class="rtop">(.*?)<\/div>/)?.[1]
}
/** 게임 요약 위쪽의 순위(.herorank 안쪽) */
const heroRankLine = (html: string) => html.match(/<span class="herorank">(.*?)<\/span><\/div>/)?.[1]
/** 추천 목록 카드의 순위·점수 줄에서 순위 부분만 */
const listRankPart = (rank: number | null, score: number | null) => listRankLine(rank, score)?.match(/^<span class="rrank[^"]*">.*?<\/span>/)?.[0]

// 2026-12-13 FE 담당자 결정(게임 요약 보완 2): 게임 요약 제목 옆에는 순위만 두고 '추천 점수 N점'은 뺀다. 추천 목록 카드는 그대로다.
// 이 묶음의 '추천 점수 69.0점이 있다', '목록의 순위·점수 줄 전체와 같다' 단언은 그 결정에 맞춰 바꿨다.
describe('영어 제목 옆의 추천 순위', () => {
  it('영어 제목 바로 오른쪽, 한글 제목 위에 붙는다', () => {
    const html = hero({ rank: { rank: 2, score: 69 } })
    expect(html).toMatch(/<div class="heroname"><span class="eyebrow">Lies of P<\/span><span class="herorank">/)
    expect(html.indexOf('herorank')).toBeLessThan(html.indexOf('<h1>P의 거짓</h1>'))
    expect(textOf(html)).toContain('추천 2위')
  })

  it('제목 옆에는 순위만 있고 추천 점수는 적지 않는다(점수가 있는 게임도)', () => {
    for (const rank of [{ rank: 2, score: 69 }, { rank: 1, score: 72.3 }]) {
      const html = hero({ rank })
      expect(heroRankLine(html)).toBe(`<span class="rrank">추천 ${rank.rank}위</span>`)
      expect(html).not.toContain('추천 점수')
      expect(html).not.toContain('rscore')
    }
  })

  it('순위 글자와 마크업은 추천 목록 카드의 순위 부분과 같다', () => {
    expect(heroRankLine(hero({ rank: { rank: 2, score: 69 } }))).toBe(listRankPart(2, 69))
    expect(heroRankLine(hero({ rank: { rank: 1, score: 72.3 } }))).toBe(listRankPart(1, 72.3))
    expect(heroRankLine(hero({ rank: { rank: null, score: null } }))).toBe(listRankPart(null, null))
  })

  it('추천 목록 카드에는 점수가 그대로 있다', () => {
    expect(listRankLine(2, 69)).toBe('<span class="rrank">추천 2위</span><span class="rscore">추천 점수 <b>69.0</b>점</span>')
    expect(listRankLine(null, null)).toBe('<span class="rrank none">순위 없음</span>')
  })

  it('선호도는 있지만 순위가 없는 게임은 추천 목록처럼 "순위 없음"이고 점수를 적지 않는다', () => {
    const html = hero({ rank: { rank: null, score: null } })
    expect(html).toContain('<span class="rrank none">순위 없음</span>')
    expect(html).not.toContain('추천 점수')
  })

  it('순위 정보가 없으면(선호도 없음, 받는 중, 목록에 없음) 순위·점수 표시를 생략한다', () => {
    for (const html of [hero(), hero({ rank: null })]) {
      expect(html).not.toContain('herorank')
      expect(html).not.toContain('순위')
      expect(html).not.toContain('추천 점수')
      expect(html).toContain('<span class="eyebrow">Lies of P</span>')
    }
  })
})

describe('Steam 추천율(게임 정보 자리, 명세 3-2절 steam_score)', () => {
  const score: SteamScore = {
    korean: { positive_count: 5354, negative_count: 435, total_count: 5789, label: 'Very Positive' },
    all: { positive_count: 78362, negative_count: 7225, total_count: 85587, label: 'Very Positive' },
  }

  it('장르·표본 줄 아래, 게임 정보 단추 위에 한국어 리뷰 기준 추천율과 기준 리뷰 수를 적는다', () => {
    const html = hero({ game: detail({ steam_score: score }) })
    const text = textOf(html)
    expect(text).toContain('Steam 추천율 92%')
    expect(text).toContain('한국어 리뷰 5,789개 기준')
    expect(html).toMatch(/<p class="steamrate">/)
    expect(html.indexOf('<h1>')).toBeLessThan(html.indexOf('steamrate'))
    expect(html.indexOf('steamrate')).toBeLessThan(html.indexOf('class="gibtn"'))
    // 전체 언어 값(92%가 아닌 91.6%)과 섞지 않는다
    expect(text).not.toContain('85,587')
  })

  it('순위 줄에는 넣지 않는다', () => {
    const html = hero({ game: detail({ steam_score: score }), rank: { rank: 2, score: 69 } })
    expect(heroRankLine(html)).not.toContain('Steam')
  })

  it('값이 없거나 건수가 맞지 않으면 그리지 않는다(지어내지 않는다)', () => {
    expect(hero()).not.toContain('Steam 추천율')
    const broken: SteamScore = { ...score, korean: { ...score.korean, positive_count: 6000 } }
    expect(hero({ game: detail({ steam_score: broken }) })).not.toContain('Steam 추천율')
    const empty: SteamScore = { ...score, korean: { positive_count: 0, negative_count: 0, total_count: 0, label: '' } }
    expect(hero({ game: detail({ steam_score: empty }) })).not.toContain('Steam 추천율')
  })
})
