import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import type { AnalysisAspect, AspectTags } from '../api/types'
import { Donut } from '../components/charts/Donut'
import type { AspectId } from '../constants/aspects'
import { ProsConsView } from './ProsConsPage'
import { MyCriteria, MyCriteriaView } from './summary/MyCriteria'

// 5단계: 게임 요약의 '내 기준으로 본 평가'(문단 + 카드 4장)와 장단점 상세를 정적 렌더링으로 본다.
// 클릭·이동·화면 너비는 브라우저 검사에서 따로 본다. 건수와 태그는 FE가 지어낸 시험용 값이다.

function aspect(id: AspectId, positive: number, neutral: number, negative: number, tags: AspectTags | null = null): AnalysisAspect {
  const overall = { positive_count: positive, neutral_count: neutral, negative_count: negative, evaluated_count: positive + neutral + negative, info_count: 0 }
  return { aspect_id: id, playtime_median_minutes: null, overall, bins: [], summary: null, tags }
}

const prefs = { positive: ['story', 'control_combat'] as [AspectId, AspectId], negative: ['difficulty', 'rules'] as [AspectId, AspectId] }
const textOf = (html: string) => html.replace(/<[^>]+>/g, '')

function renderMine(aspects: AnalysisAspect[]) {
  return renderToStaticMarkup(
    <MemoryRouter>
      <MyCriteriaView appId={7} preferences={prefs} aspects={aspects} />
    </MemoryRouter>,
  )
}

const base = [
  aspect('story', 55, 3, 4),
  aspect('control_combat', 45, 3, 65, { positive: ['#손맛'], negative: ['#구르기판정', '#공격패턴'] }),
  aspect('difficulty', 67, 3, 45),
  aspect('rules', 13, 0, 13),
]

describe("게임 요약 '내 기준으로 본 평가' 문단(v3 472행 구조)", () => {
  const html = renderMine(base)
  const text = textOf(html)

  // 2026-12-13 FE 담당자 결정(게임 요약 상단 보완): 맨 아래 '선택 기준 · …' 줄은 위 문단이 이미 설명한 네 요소를 다시 늘어놓는 줄이라 지운다.
  // 이전 테스트는 걱정 문단 뒤에 그 줄이 있다고 보았다(요구사항이 바뀜). 줄을 만드는 lib/fitSummary의 basis와 그 테스트는 그대로 둔다
  it('맨 위 두 줄 → 선호 문단 → 걱정 문단 순서로 나온다', () => {
    const order = [
      '내 기준으로 본 평가',
      '스토리·세계관·캐릭터를 중요하게 본다면 기대해도 좋아요.',
      '조작·전투는 아쉽다는 평가가 더 많아요. 구매 전에 확인해보세요.',
      '1순위로 고른 스토리·세계관·캐릭터는 62건 중 55건이 긍정적이에요.',
      '반면 2순위인 조작·전투는 113건 중 65건이 부정적이어서, #구르기판정 #공격패턴 관련 리뷰를 읽어보는 게 좋아요.',
      '걱정 요소로 고른 난이도는 부정 39%, 규칙·전략은 26건 중 부정 13건이에요. 아래에서 각 요소의 근거를 확인할 수 있어요.',
      '중요하게 보는 요소',
      '구매할 때 걱정하는 요소',
    ].map((part) => text.indexOf(part))
    expect(order.every((at) => at >= 0)).toBe(true)
    expect(order).toEqual([...order].sort((a, b) => a - b))
  })

  it("'선택 기준 · …' 줄은 그리지 않는다(빈 문단도 남기지 않는다). 걱정 문단이 상자의 마지막 문단", () => {
    expect(text).not.toContain('선택 기준')
    const box = html.slice(html.indexOf('<div class="summary">'), html.indexOf('<h2>중요하게 보는 요소</h2>'))
    expect(box).not.toContain('class="muted"')
    expect(box.trimEnd().endsWith('</p></div>')).toBe(true)
    expect(box.lastIndexOf('<p class="summarybody">')).toBeGreaterThan(box.lastIndexOf('<p class="lead">'))
    // 문단 <p>만 센다(아이콘 svg의 <path>는 빼고): 큰 문장, 선호, 걱정
    expect(box.match(/<p[\s>]/g)?.length).toBe(3)
  })

  it('v3의 "제공 데이터로 작성한 요약 예시"와 손으로 쓴 구절은 넣지 않는다. 화면 말은 요소다', () => {
    expect(text).not.toContain('제공 데이터로 작성한')
    expect(text).not.toContain('공격 패턴과 패링')
    expect(text).not.toContain('속성')
  })

  it('숫자와 긍·부정은 색을 넣는 조각으로, 요소 이름은 아이콘과 함께 나온다', () => {
    expect(html).toContain('<b class="pos">55건</b>')
    expect(html).toContain('<b class="neg">부정적</b>')
    expect(html).toContain('<b class="neg">부정 39%</b>')
    expect(html).toMatch(/class="pick"><span class="pickicon"[^>]*><svg/)
  })

  it('태그는 글자로만 나온다: 단추도 링크도 아니고, 서버 값 그대로다', () => {
    expect(html).toContain('<span class="fittag">#구르기판정</span>')
    expect(html).toContain('<span class="fittag">#공격패턴</span>')
    const summary = html.slice(0, html.indexOf('중요하게 보는 요소'))
    expect(summary).not.toContain('<button')
    expect(summary).not.toContain('<a ')
    // 문단에는 긍정 태그를 쓰지 않는다.
    // 2026-12-13 팀 결정(요약과 태그를 따로 판단, 태그 10건부터): 아래 카드는 서버 요약이 없어도 서버가 준 태그를 보이므로
    // 이 단언의 범위를 화면 전체(이전)에서 문단으로 좁혔다. 문단에 대한 요구사항은 그대로다. 카드 쪽은 summaryTagsCriteria.test.tsx가 본다
    expect(textOf(summary)).not.toContain('#손맛')
  })

  it('서버 태그에 꺾쇠가 있어도 글자로만 나온다(HTML로 넣지 않는다)', () => {
    const tagged = renderMine([aspect('story', 55, 3, 4), aspect('control_combat', 45, 3, 65, { positive: [], negative: ['<img src=x>'] })])
    expect(tagged).toContain('<span class="fittag">&lt;img src=x&gt;</span>')
  })
})

// 2026-12-13 FE 담당자 결정(게임 요약 상단 배치): 큰 문장 두 개는 늘 위아래 두 줄(줄 사이만 아주 살짝 넓힘). 글자는 그대로
describe("'내 기준으로 본 평가' 큰 문장 두 줄", () => {
  it('두 문장이 각각 한 줄 단위(leadline)로 나뉘고 글자는 그대로', () => {
    const html = renderMine([aspect('story', 55, 3, 4), aspect('control_combat', 45, 3, 65)])
    const lead = html.slice(html.indexOf('<p class="lead">'), html.indexOf('</p>', html.indexOf('<p class="lead">')))
    expect(lead.match(/<span class="leadline">/g)).toHaveLength(2)
    expect(lead).not.toContain('<br/>')
    const lines = lead.split('<span class="leadline">').slice(1).map((part) => part.replace(/<[^>]+>/g, ''))
    expect(lines[0]).toBe('스토리·세계관·캐릭터를 중요하게 본다면 기대해도 좋아요.')
    expect(lines[1]).toBe('조작·전투는 아쉽다는 평가가 더 많아요. 구매 전에 확인해보세요.')
  })
})

describe('카드 4장', () => {
  it('선호 2장, 걱정 2장이고 카드를 누르면 그 요소의 요소별 평가로 간다(흐름 2번)', () => {
    const html = renderMine(base)
    const hrefs = [...html.matchAll(/<a class="card[^"]*"[^>]*href="([^"]+)"/g)].map((m) => m[1])
    expect(hrefs).toEqual(['/games/7/aspects?aspect=story', '/games/7/aspects?aspect=control_combat', '/games/7/aspects?aspect=difficulty', '/games/7/aspects?aspect=rules'])
  })

  it('판정 문장과 건수를 함께 적는다(설계서 4-8절 (사))', () => {
    const text = textOf(renderMine(base))
    expect(text).toContain('기대해도 좋아요')
    expect(text).toContain('62건 중 55건이 긍정')
    expect(text).toContain('아쉽다는 평가가 더 많아요')
    expect(text).toContain('113건 중 65건이 부정')
    expect(text).toContain('일부 아쉽다는 평가가 있어요')
    expect(text).toContain('115건 중 45건이 부정')
    expect(text).toContain('걱정한 대로 불만이 많아요')
    expect(text).toContain('26건 중 13건이 부정')
  })

  // FE 담당자 결정 2026-12-13(108번). 이전 기대값: 난이도 카드 'aria-label="긍정 67건, 평가 115건"'(많은 쪽)
  it('원 그래프: 선호 요소는 많은 쪽, 걱정 요소는 10건 이상이면 늘 부정 비율', () => {
    const html = renderMine(base)
    expect(html).toContain('aria-label="긍정 55건, 평가 62건"')
    expect(html).toContain('aria-label="부정 65건, 평가 113건"')
    expect(html).toContain('aria-label="부정 45건, 평가 115건"')
    expect(html).toContain('aria-label="부정 13건, 평가 26건"')
    const difficulty = html.slice(html.indexOf('aspect=difficulty"'), html.indexOf('aspect=rules"'))
    expect(difficulty).toContain('class="dn neg"')
    expect(difficulty).toContain('>39%<')
    expect(textOf(difficulty)).toContain('115건 중 45건이 부정')
    expect(difficulty).not.toContain('58%')
  })

  it('걱정 요소 카드: 부정이 0건이어도 부정 비율(0%)을 보여 준다. 10건 미만은 건수 표시 그대로', () => {
    const html = renderMine([aspect('difficulty', 10, 0, 0), aspect('rules', 5, 0, 4)])
    const difficulty = html.slice(html.indexOf('aspect=difficulty"'), html.indexOf('aspect=rules"'))
    expect(difficulty).toContain('aria-label="부정 0건, 평가 10건"')
    expect(textOf(difficulty)).toContain('크게 걱정하지 않아도 돼요')
    const rules = html.slice(html.indexOf('aspect=rules"'))
    expect(rules).toContain('aria-label="평가 9건, 리뷰 적음"')
    expect(rules).not.toContain('%')
  })

  it('선호 요소 카드: 동점은 양쪽 건수를, 둘 다 0건이면 "모두 보통"을 적는다(107번)', () => {
    const tie = renderMine([aspect('story', 3, 4, 3)])
    const tieCard = textOf(tie.slice(tie.indexOf('aspect=story"'), tie.indexOf('aspect=control_combat"')))
    expect(tieCard).toContain('평가가 갈려요')
    expect(tieCard).toContain('10건 중 긍정 3건, 부정 3건')
    const neutral = renderMine([aspect('story', 0, 10, 0)])
    const neutralCard = textOf(neutral.slice(neutral.indexOf('aspect=story"'), neutral.indexOf('aspect=control_combat"')))
    expect(neutralCard).toContain('평가가 모두 보통이에요')
    expect(neutralCard).toContain('10건 모두 보통')
    expect(neutralCard).not.toContain('평가가 갈려요')
    expect(neutralCard).not.toContain('0건이 긍정')
  })

  // FE 담당자 결정 2026-12-13: 선호 요소가 10건 이상이고 전부 보통이면 원 그래프도 "100% 보통". 이전: "0% 긍정"
  it('선호 요소 카드: 전부 보통이면 원 그래프가 100% 보통이다. 평가 없음(0건)과 다르게 보인다', () => {
    // 스토리 카드 한 장만 자른다(<a class="card …">부터 </a>까지)
    const cardOf = (html: string) => {
      const start = html.lastIndexOf('<a ', html.indexOf('aspect=story"'))
      return html.slice(start, html.indexOf('</a>', start))
    }
    const neutral = cardOf(renderMine([aspect('story', 0, 10, 0)]))
    expect(neutral).toContain('aria-label="보통 10건, 평가 10건"')
    expect(neutral).toContain('class="dn neu"')
    expect(neutral).toContain('>100%<')
    expect(neutral).toContain('>보통<')
    expect(neutral).not.toContain('>0%<') // "0% 긍정"이 남지 않는다
    expect(neutral).not.toContain('>긍정<')
    expect(neutral).toContain('stroke-dasharray="238.76 0.00"') // 고리 전체를 채운다
    expect(neutral).not.toContain('fewcard')
    const none = cardOf(renderMine([aspect('story', 0, 0, 0)]))
    expect(none).toContain('aria-label="평가 0건"')
    expect(none).toContain('stroke-dasharray="4 5"') // 점선 고리
    expect(none).toContain('fewcard')
    expect(none).not.toContain('%')
    expect(textOf(none)).toContain('평가 없음')
    expect(textOf(neutral)).not.toContain('평가 없음')
  })

  it('걱정 요소 카드는 전부 보통이어도 부정 비율(0% 부정) 그대로다', () => {
    const html = renderMine([aspect('difficulty', 0, 10, 0)])
    const card = html.slice(html.indexOf('aspect=difficulty"'), html.indexOf('aspect=rules"'))
    expect(card).toContain('aria-label="부정 0건, 평가 10건"')
    expect(card).toContain('class="dn neg"')
    expect(card).not.toContain('100%')
  })

  it('전부 보통은 정확히 긍정 0·부정 0일 때만이다. 9건 이하나 긍정이 1건이라도 있으면 아니다', () => {
    const cardOf = (html: string) => html.slice(html.indexOf('aspect=story"'), html.indexOf('aspect=control_combat"'))
    expect(cardOf(renderMine([aspect('story', 0, 9, 0)]))).toContain('aria-label="평가 9건, 리뷰 적음"')
    expect(cardOf(renderMine([aspect('story', 1, 98, 1)]))).toContain('aria-label="긍정 1건, 평가 100건"')
  })

  it('배지: 내가 고른 것 중 가장 좋은 평가와 가장 아쉬운 평가', () => {
    const html = renderMine(base)
    expect(html.match(/내가 고른 것 중 가장 좋은 평가/g)).toHaveLength(1)
    expect(html.match(/내가 고른 것 중 가장 아쉬운 평가/g)).toHaveLength(1)
    const storyCard = html.slice(html.indexOf('aspect=story"'), html.indexOf('aspect=control_combat"'))
    expect(storyCard).toContain('가장 좋은 평가')
    const combatCard = html.slice(html.indexOf('aspect=control_combat"'), html.indexOf('aspect=difficulty"'))
    expect(combatCard).toContain('가장 아쉬운 평가')
    // 배지는 임시 기준이라 화면에 '예시 기준'이라고 적는다(설계서 4-8절 (바))
    expect(textOf(html)).toContain('예시 기준')
  })

  it('배지가 없으면 예시 기준 안내도 없다', () => {
    expect(textOf(renderMine([aspect('story', 5, 0, 4)]))).not.toContain('예시 기준')
  })

  it('건수 묶음(overall)이 없는 요소가 와도 화면이 죽지 않고 안내를 보인다', () => {
    const noOverall = { ...aspect('story', 1, 1, 1), overall: null } as unknown as AnalysisAspect
    const text = textOf(renderMine([noOverall, aspect('control_combat', 45, 3, 65)]))
    expect(text).toContain('스토리·세계관·캐릭터는 현재 평가 정보를 표시할 수 없어요.')
    expect(text).toContain('113건 중 65건이 부정')
  })

  it('tags가 배열이 아니거나 글자가 아닌 값이 섞여 있으면 쓰지 않는다', () => {
    const weird = aspect('control_combat', 45, 3, 65, { positive: [], negative: '#글자' } as unknown as AspectTags)
    expect(renderMine([aspect('story', 55, 3, 4), weird])).not.toContain('fittag')
    const mixed = aspect('control_combat', 45, 3, 65, { positive: [], negative: [3, '', '#남는태그'] } as unknown as AspectTags)
    expect(renderMine([aspect('story', 55, 3, 4), mixed]).match(/class="fittag">([^<]*)</g)).toEqual(['class="fittag">#남는태그<'])
  })

  const card = (positive: number, neutral: number, negative: number) => {
    const html = renderMine([aspect('story', positive, neutral, negative)])
    return html.slice(html.indexOf('aspect=story"'), html.indexOf('aspect=control_combat"'))
  }

  it('0건: 평가 없음. 비율 없음', () => {
    const html = card(0, 0, 0)
    expect(textOf(html)).toContain('평가 없음')
    expect(html).not.toContain('%')
    expect(html).toContain('aria-label="평가 0건"')
  })

  it('9건: 아직 리뷰가 적어요. 건수만, 비율 없음', () => {
    const html = card(5, 0, 4)
    expect(textOf(html)).toContain('아직 리뷰가 적어요')
    expect(textOf(html)).toContain('평가 9건 · 긍정 5 · 부정 4')
    expect(html).not.toContain('%')
    expect(html).toContain('aria-label="평가 9건, 리뷰 적음"')
  })

  it('10건·29건·30건: 판정 문장과 비율이 나온다', () => {
    expect(textOf(card(5, 2, 3))).toContain('좋다는 평가가 더 많아요') // +20%p
    expect(card(5, 2, 3)).toContain('50%')
    expect(textOf(card(20, 4, 5))).toContain('기대해도 좋아요') // 29건
    expect(card(20, 4, 5)).toContain('69%')
    expect(textOf(card(20, 5, 5))).toContain('30건 중 20건이 긍정')
    expect(card(20, 5, 5)).toContain('67%')
  })

  it('응답에 없거나 건수가 맞지 않는 요소는 숫자 대신 안내를 보인다', () => {
    const broken = aspect('story', 55, 3, 4)
    broken.overall.evaluated_count = 70
    const html = renderMine([broken])
    const storyCard = html.slice(html.indexOf('aspect=story"'), html.indexOf('aspect=control_combat"'))
    expect(textOf(storyCard)).toContain('현재 평가 정보를 표시할 수 없어요')
    expect(storyCard).not.toContain('%')
    expect(storyCard).not.toContain('55')
  })
})

describe("'내 기준으로 본 평가' 영역의 그 밖의 상태", () => {
  const ready = (aspects: AnalysisAspect[] | null) =>
    ({ status: 'ready', data: { app_id: 7, analysis_status: aspects ? 'ready' : 'not_analyzed', last_published_at: null, review_count: null, playtime_median_minutes: null, bins: null, aspects } }) as unknown as Parameters<typeof MyCriteria>[0]['analysis']
  const renderArea = (preferences: typeof prefs | null, analysis: Parameters<typeof MyCriteria>[0]['analysis']) =>
    renderToStaticMarkup(
      <MemoryRouter>
        <MyCriteria appId={7} preferences={preferences} analysis={analysis} onRetry={() => {}} onPick={() => {}} />
      </MemoryRouter>,
    )

  it('선호도가 없으면 안내와 단추만(설계서 4-4절)', () => {
    const html = renderArea(null, ready(base))
    expect(textOf(html)).toContain('기준을 고르면 내 기준으로 본 평가를 볼 수 있어요.')
    expect(html).toContain('내 기준 고르기</button>')
    expect(html).not.toContain('withdonut')
  })

  it('집계 응답에 요소가 없으면(aspects null) 영역을 비우지 않고 안내를 보인다', () => {
    const html = renderArea(prefs, ready(null))
    expect(textOf(html)).toContain('내 기준으로 본 평가')
    expect(html).toContain('areamsg')
    expect(html).not.toContain('withdonut')
  })

  it('집계 응답이 오면 문단과 카드 4장', () => {
    expect(renderArea(prefs, ready(base)).match(/class="card jump withdonut/g)).toHaveLength(4)
  })
})

describe('원 그래프(그래프 층: 받은 값만 그린다)', () => {
  it('몫만큼 색을 칠하고 가운데 글자와 설명을 적는다', () => {
    const html = renderToStaticMarkup(<Donut share={0.25} tone="neg" center="25%" caption="부정" label="부정 5건, 평가 20건" />)
    expect(html).toContain('role="img"')
    expect(html).toContain('aria-label="부정 5건, 평가 20건"')
    expect(html).toContain('class="dn neg"')
    expect(html).toContain('>25%<')
    // 둘레 2π×38 = 238.76의 4분의 1
    expect(html).toContain('stroke-dasharray="59.69 179.07"')
  })

  it('몫이 없으면(리뷰가 적거나 없음) 점선 고리만 그린다', () => {
    const html = renderToStaticMarkup(<Donut share={null} tone="pos" center="9건" caption="리뷰 적음" label="평가 9건, 리뷰 적음" />)
    expect(html).toContain('stroke-dasharray="4 5"')
    expect(html).toContain('class="dn fewn"')
    expect(html.match(/<circle/g)).toHaveLength(1)
  })
})

describe('장단점 상세(설계서 4-8절 (다))', () => {
  const list = [
    aspect('story', 55, 3, 4), // 긍정 대표, 부정 접힘
    aspect('control_combat', 45, 3, 65), // 긍정 아래 묶음, 부정 대표
    aspect('rules', 13, 0, 13), // 양쪽 아래 묶음
    aspect('world', 2, 0, 0), // 양쪽 접힘
    aspect('multiplayer', 0, 0, 0), // 평가 0건
  ]
  const html = renderToStaticMarkup(
    <MemoryRouter>
      <ProsConsView appId={7} aspects={list} mine={['story']} />
    </MemoryRouter>,
  )
  const [posCol, negCol] = html.split('많이 지적받는 요소')
  const text = textOf(html)

  it('두 칸과 세 묶음. 화면 말은 요소다', () => {
    expect(text).toContain('좋게 평가받는 요소')
    expect(text).toContain('많이 지적받는 요소')
    expect(text).toContain('부정이 더 많지만 좋게 본 사람도 있어요')
    expect(text).toContain('긍정이 더 많지만 아쉽다는 사람도 있어요')
    expect(text).toContain('긍정 평가가 적은 요소 2개')
    expect(text).toContain('부정 평가가 적은 요소 3개')
    expect(text).not.toContain('속성')
  })

  it('대표는 순위와 비율·건수, 접힌 묶음은 건수만', () => {
    expect(textOf(posCol)).toContain('1스토리·세계관·캐릭터')
    expect(posCol).toContain('89%<small>긍정 55/62건</small>')
    expect(negCol).toContain('58%<small>부정 65/113건</small>')
    expect(posCol).toContain('<span class="pcv few">2건</span>')
    expect(posCol).toContain('<span class="pcv few">0건</span>')
  })

  it('항목을 누르면 그 요소의 요소별 평가로 간다(흐름 5번). 내가 고른 요소에는 ★', () => {
    expect(posCol).toContain('href="/games/7/aspects?aspect=story"')
    expect(negCol).toContain('href="/games/7/aspects?aspect=control_combat"')
    expect(posCol).toContain('aria-label="조작·전투 긍정 45건, 요소별 평가로 이동"')
    expect(html.match(/class="pcstar"/g)).toHaveLength(2) // 두 칸에 한 번씩
  })

  it('정렬 단추: 처음은 비율 순', () => {
    expect(posCol).toMatch(/aria-pressed="true"[^>]*>비율 순/)
    expect(posCol).toMatch(/aria-pressed="false"[^>]*>건수 순/)
  })

  it('★가 붙은 항목은 링크 이름에도 "내가 고른 요소"가 들어간다(화면 낭독기)', () => {
    expect(posCol).toContain('aria-label="스토리·세계관·캐릭터 긍정 55건, 내가 고른 요소, 요소별 평가로 이동"')
    expect(negCol).toContain('aria-label="조작·전투 부정 65건, 요소별 평가로 이동"')
  })

  it('응답이 이상해도 화면이 죽지 않는다: 건수 묶음이 없는 요소, 건수가 맞지 않는 요소, 같은 요소가 두 번, 모르는 요소', () => {
    const noOverall = { ...aspect('art', 1, 1, 1), overall: null } as unknown as AnalysisAspect
    const broken = aspect('sound', 30, 0, 5)
    broken.overall.evaluated_count = 20
    const unknown = { ...aspect('story', 40, 0, 0), aspect_id: 'nope' } as unknown as AnalysisAspect
    const odd = renderToStaticMarkup(
      <MemoryRouter>
        <ProsConsView appId={7} aspects={[aspect('story', 55, 3, 4), aspect('story', 1, 0, 0), noOverall, broken, unknown]} mine={[]} />
      </MemoryRouter>,
    )
    expect(odd.match(/class="pcit/g)).toHaveLength(2) // 스토리 하나가 두 칸에 한 번씩
    expect(odd).toContain('긍정 55/62건')
    expect(textOf(odd)).toContain('평가 정보를 표시할 수 없는 요소 2개는 목록에서 뺐어요.')
  })

  it('대표가 하나도 없으면 없다고 적는다', () => {
    const empty = renderToStaticMarkup(
      <MemoryRouter>
        <ProsConsView appId={7} aspects={[aspect('world', 2, 0, 0)]} mine={[]} />
      </MemoryRouter>,
    )
    expect(textOf(empty).match(/여기에 해당하는 요소가 없어요/g)).toHaveLength(2)
  })
})
