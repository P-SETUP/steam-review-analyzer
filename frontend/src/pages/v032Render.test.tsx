import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import type { Caution, RecommendationAspect, RecommendationItem, Strength } from '../api/types'
import type { AspectId } from '../constants/aspects'
import { RecommendationResults, ScoreMethod } from './RecommendationPage'
import { Overall } from './SummaryPage'

// 백엔드 명세 v0.3.2(2026-12-14, 팀 저장소 docs/api-spec.md) 맞춤. 규칙은 팀 결정, 화면 문구는 서현 결정(FE 표시 기준).
// 정적 렌더링으로 글자만 본다. 리뷰 카드 머리줄 정렬(ISSUE-080)은 CSS라서 브라우저 검사에서 본다.

function strength(aspect_id: string, positive_count: number, evaluated_count: number): Strength {
  return { aspect_id: aspect_id as AspectId, positive_count, evaluated_count, playtime_median_minutes: null, summary: `${aspect_id} 요약`, representative_review: null }
}
function caution(aspect_id: string, negative_count: number, evaluated_count: number): Caution {
  return { aspect_id: aspect_id as AspectId, negative_count, evaluated_count, playtime_median_minutes: null, summary: null, representative_review: null }
}
const overall = (strengths: Strength[], cautions: Caution[]) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <Overall appId={1} linked strengths={strengths} cautions={cautions} mine={[]} />
    </MemoryRouter>,
  )

describe('게임 요약 "이 게임 전체로 보면"의 기준 문구 (명세 v0.3.2 3-2절 423줄)', () => {
  it('장점·주의 기준이 게임마다 달라져(표본의 5%, 최소 10건) 숫자 없이 적는다', () => {
    const html = overall([strength('story', 12, 15)], [caution('tech', 9, 12)])
    expect(html).toContain('<p class="muted ovbasis">평가가 충분한 요소 중에서 골랐어요.</p>')
    expect(html).not.toContain('30건 이상')
    expect(html).not.toMatch(/평가 \d+건 이상인 요소/)
  })

  it('장점·주의가 비어 있어도(Lingo처럼 리뷰가 적은 게임) 같은 문구를 두고 요소가 없다고 적는다', () => {
    const html = overall([], [])
    expect(html).toContain('평가가 충분한 요소 중에서 골랐어요.')
    expect(html.match(/여기에 해당하는 요소가 없어요/g)).toHaveLength(2)
  })
})

function aspect(aspect_id: AspectId, evaluated: number): RecommendationAspect {
  return { aspect_id, positive_count: evaluated, neutral_count: 0, negative_count: 0, evaluated_count: evaluated }
}
const four = (a: number, b: number, c: number, d: number) => [aspect('story', a), aspect('art', b), aspect('tech', c), aspect('price', d)]

function item(app_id: number, rank: number | null, score: number | null, aspects: RecommendationAspect[] | null): RecommendationItem {
  return {
    app_id,
    analysis_status: aspects === null ? 'not_analyzed' : 'ready',
    last_published_at: null,
    name_ko: `게임${app_id}`,
    name_en: `Game ${app_id}`,
    image_url: '',
    price: { is_free: false, amount: 64800, currency: 'KRW' },
    genres: ['액션'],
    play_modes: ['싱글플레이'],
    rank,
    score,
    aspects,
  }
}
const results = (items: RecommendationItem[]) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <RecommendationResults items={items} query="" showAll onToggle={() => {}} />
    </MemoryRouter>,
  )
/** 한 카드(링크 하나)의 마크업 */
const cardOf = (html: string, appId: number) => html.match(new RegExp(`<a [^>]*href="/games/${appId}"[\\s\\S]*?</a>`))?.[0] ?? ''

describe('추천 카드의 표본 근거 줄 (명세 v0.3.2 3-1절 329줄, 서현 결정 2026-12-14)', () => {
  const list = [item(1, 1, 71.4, four(40, 30, 20, 10)), item(2, 2, 60.2, four(40, 9, 20, 10)), item(3, 3, 52.1, four(1, 2, 3, 9)), item(4, null, null, four(0, 5, 5, 5))]

  it('순위 있는 카드는 "전체 플레이타임 리뷰 기준" 대신 표본 문구만 보인다', () => {
    const html = results(list)
    expect(html).not.toContain('전체 플레이타임 리뷰 기준')
    expect(cardOf(html, 1)).toContain('<p class="rbasis">4개 요소 평가 근거 확보</p>')
    expect(cardOf(html, 2)).toContain('<p class="rbasis">일부 요소 표본 부족</p>')
    expect(cardOf(html, 3)).toContain('<p class="rbasis">전체 요소 표본 부족</p>')
  })

  it('표본 줄은 카드에서 장르·가격 줄 다음, 상세 보기 앞에 있다(v3의 기준 줄 자리)', () => {
    const card = cardOf(results(list), 2)
    const at = ['class="rkind"', 'class="rbasis"', 'class="rlink"'].map((part) => card.indexOf(part))
    expect(at.every((i) => i >= 0)).toBe(true)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
  })

  it('화면 읽기용 카드 이름에도 같은 문구가 들어간다', () => {
    const html = results(list)
    expect(cardOf(html, 1)).toContain('aria-label="게임1, 추천 1위, 추천 점수 71.4점, 4개 요소 평가 근거 확보, 게임 상세 보기"')
    expect(cardOf(html, 3)).toContain('aria-label="게임3, 추천 3위, 추천 점수 52.1점, 전체 요소 표본 부족, 게임 상세 보기"')
  })

  it('순위 없는 카드는 지금처럼 점수를 못 낸 이유만 보이고 표본 문구는 없다', () => {
    const card = cardOf(results(list), 4)
    expect(card).toContain('평가가 없어 점수를 내지 않았어요')
    expect(card).not.toMatch(/표본 부족|근거 확보/)
    const notAnalyzed = cardOf(results([item(5, null, null, null)]), 5)
    expect(notAnalyzed).toContain('<p class="rbasis">아직 분석하지 않은 게임이에요</p>')
    expect(notAnalyzed).not.toMatch(/표본 부족|근거 확보/)
  })

  it('순위가 있는데 요소가 4개가 아니면(명세에 없는 응답) 문구를 지어내지 않고 줄을 두지 않는다', () => {
    const card = cardOf(results([item(6, 1, 50, [])]), 6)
    expect(card).not.toContain('class="rbasis"')
    expect(card).not.toContain('전체 플레이타임 리뷰 기준')
    expect(card).toContain('aria-label="게임6, 추천 1위, 추천 점수 50.0점, 게임 상세 보기"')
  })
})

describe('추천 점수 설명 (명세 v0.3.2 3-1절 325~329줄, 문구는 서현 결정)', () => {
  const SHRINK = '평가가 10건 미만인 요소는 건수가 적을수록 50점에 가깝게 계산해요. 예를 들어 평가 1건에 긍정률 100%면 55점으로 넣어요.'
  const FORMULA = '추천 점수 = 선호 1순위 긍정률 × 0.30 + 선호 2순위 긍정률 × 0.20 + (100 − 비선호 1순위 부정률) × 0.30 + (100 − 비선호 2순위 부정률) × 0.20'
  const LAST = '100점 만점이고 서버가 소수 첫째 자리까지 계산해요. 고른 요소 중 하나라도 평가가 없으면 점수를 내지 않아요.'

  it('기본식은 그대로 두고 표본 보정 문장을 쉬운 말과 예시로 더한다', () => {
    const html = renderToStaticMarkup(<ScoreMethod />)
    expect(html).toContain('<summary>추천 점수는 어떻게 계산하나요?</summary>')
    expect(html).toContain('선호 요소의 긍정률은 높을수록, 구매를 망설이게 하는 요소의 부정률은 낮을수록 점수가 높아져요.')
    expect(html).toContain(FORMULA)
    expect(html).toContain(SHRINK)
    expect(html).toContain(`<p>${LAST}</p>`)
    expect(html.indexOf(FORMULA)).toBeLessThan(html.indexOf(SHRINK))
    expect(html.indexOf(SHRINK)).toBeLessThan(html.indexOf(LAST))
  })

  it('계산식이 정해졌으므로 임시 기준이라는 말은 없다', () => {
    const html = renderToStaticMarkup(<ScoreMethod />)
    expect(html).not.toContain('임시')
    expect(html).not.toContain('팀 협의 전')
  })
})
