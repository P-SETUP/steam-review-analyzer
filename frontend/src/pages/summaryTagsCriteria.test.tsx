import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import type { AnalysisAspect, AspectTags } from '../api/types'
import type { AspectId } from '../constants/aspects'
import { MIN_EVALUATED, MIN_FOR_SUMMARY, MIN_FOR_TAGS } from '../constants/thresholds'
import { AspectOverview } from './AspectsPage'
import { MyCriteriaView } from './summary/MyCriteria'

// 2026-12-13 팀 결정(백엔드 명세 v0.3.1 1-5절·3-3절, FE 담당자 전달):
//  - 요약(summary): 평가 3건 이상이고 서버가 요약을 보냈을 때 보인다
//  - 태그(tags): 평가 10건 이상이고 서버가 태그를 보냈을 때 보인다
//  - 긍정·부정 비율과 판정: 평가 10건부터(그대로)
//  - 장점·주의: 30건(그대로, 서버가 고른다)
// 요약과 태그는 따로 판단한다. 한쪽이 없다고 다른 쪽을 숨기지 않고, 없는 값을 지어내지 않는다.
// 정적 렌더링으로 글자와 구조를 본다. 값은 FE가 지어낸 시험용이다. 실제 Mock 값과 화면은 브라우저 검사에서 따로 본다.

const SUMMARY = '[시험] 서버가 준 요약 문장이에요.'
const TAGS: AspectTags = { positive: ['#시험긍정'], negative: ['#시험부정'] }

function aspect(id: AspectId, positive: number, neutral: number, negative: number, summary: string | null = null, tags: AspectTags | null = null): AnalysisAspect {
  const overall = { positive_count: positive, neutral_count: neutral, negative_count: negative, evaluated_count: positive + neutral + negative, info_count: 0 }
  return { aspect_id: id, playtime_median_minutes: null, overall, bins: [], summary, tags }
}

const textOf = (html: string) => html.replace(/<[^>]+>/g, '')
const count = (text: string, part: string) => text.split(part).length - 1
const RATIO_FROM = '평가 10건부터 비율을 보여줘요' // 게임 요약 카드의 안내(그대로)
// 요소별 평가의 안내 문구(2026-12-13 FE 담당자 결정으로 바꿈. 이전: "평가 10건부터 비율을 보여줘요 / 지금은 평가 N건이라 건수만 보여드려요.", "현재 리뷰 요약을 제공할 수 없어요.")
// 2026-12-14 FE 담당자 요청으로 다시 바꿈: "이 요소의 평가는 N건이에요. / 비율은 10건부터 표시해요." → 아래 한 문장. 1~9건에는 빈 회색 막대를 둔다
const ASPECT_RATIO_FROM = '막대그래프는 평가 10건 이상부터 제공해요.'
const OLD_ASPECT_LINES = ['이 요소의 평가는', '비율은 10건부터 표시해요.']
const EMPTY_BAR = '<div class="bar vbar emptybar" aria-hidden="true"></div>'
/** 실제 색 막대(SplitBar)의 시작 태그 */
const REAL_BAR = 'class="bar vbar"'
const NO_SUMMARY = '아직 이 요소의 리뷰 요약이 없어요.'
const SUMMARY_FROM = '평가 3건부터 요약을 보여줘요.'

describe('기준 숫자 (명세 v0.3.1 1-5절)', () => {
  it('요약 3건, 태그 10건, 비율·판정 10건', () => {
    expect([MIN_FOR_SUMMARY, MIN_FOR_TAGS, MIN_EVALUATED]).toEqual([3, 10, 10])
  })
})

describe('요소별 평가 위쪽: 요약 3건, 태그 10건, 비율 10건', () => {
  const render = (a: AnalysisAspect) => renderToStaticMarkup(<AspectOverview aspect={a} />)

  it('2건: 서버가 요약·태그를 줘도 보이지 않는다. 비율도 없다', () => {
    const html = render(aspect('story', 1, 0, 1, SUMMARY, TAGS))
    expect(html).not.toContain(SUMMARY)
    expect(html).not.toContain('리뷰 요약')
    expect(html).not.toContain('#시험')
    expect(html).not.toContain('%')
    expect(html).not.toContain(REAL_BAR)
    expect(html).toContain(EMPTY_BAR)
    expect(textOf(html)).toContain(ASPECT_RATIO_FROM)
  })

  it('3건: 서버 요약이 보인다. 태그·비율·색 막대·판정은 없고 빈 회색 막대와 막대 안내 한 문장만 있다', () => {
    const html = render(aspect('story', 2, 0, 1, SUMMARY, TAGS))
    const text = textOf(html)
    expect(text).toContain(SUMMARY)
    expect(text).toContain('리뷰 요약')
    expect(text).toContain('평가 3건 기준')
    expect(html).not.toContain('#시험')
    expect(html).not.toContain('atags')
    expect(html).not.toContain('%')
    expect(html).not.toContain(REAL_BAR)
    expect(html).toContain(EMPTY_BAR)
    for (const old of OLD_ASPECT_LINES) expect(text).not.toContain(old)
    expect(count(text, ASPECT_RATIO_FROM)).toBe(1)
    // 위쪽 평가 건수(요소 이름 옆)와 요약 아래 기준 건수는 그대로
    expect(html).toContain('<span class="aspcount">평가 3건</span>')
    expect(text).not.toContain(RATIO_FROM)
    expect(text).not.toContain('건수만 보여드려요')
    expect(text).toContain('긍정 2건 · 보통 0건 · 부정 1건')
    // 요약이 보이는데 '평가하기 어렵다'·'리뷰가 적어서 요약이 없다'고 적지 않는다
    expect(text).not.toContain('표본이 부족해서 평가하기 어려워요')
    expect(text).not.toContain('요약을 만들기엔')
  })

  it('9건: 요약은 보이고 태그와 비율은 없다', () => {
    const html = render(aspect('story', 5, 2, 2, SUMMARY, TAGS))
    expect(textOf(html)).toContain(SUMMARY)
    expect(html).not.toContain('#시험')
    expect(html).not.toContain('%')
    expect(html).not.toContain(REAL_BAR)
    expect(html).toContain(EMPTY_BAR)
    for (const old of OLD_ASPECT_LINES) expect(textOf(html)).not.toContain(old)
    expect(textOf(html)).toContain(ASPECT_RATIO_FROM)
  })

  it('10건: 요약, 태그, 비율·막대·판정이 모두 나온다', () => {
    const html = render(aspect('story', 5, 2, 3, SUMMARY, TAGS))
    const text = textOf(html)
    expect(text).toContain(SUMMARY)
    expect(html).toContain('<span class="atag pos">#시험긍정</span>')
    expect(html).toContain('<span class="atag neg">#시험부정</span>')
    expect(html).toContain(REAL_BAR)
    expect(html).not.toContain('emptybar')
    expect(html).toContain('50<small>%</small>')
    expect(text).toContain('긍정이 우세해요')
    expect(text).not.toContain(RATIO_FROM)
    expect(text).not.toContain(ASPECT_RATIO_FROM)
  })

  it('29건: 서버가 준 요약과 태그가 보인다. 30건을 기다리라는 안내가 없다', () => {
    const html = render(aspect('story', 20, 4, 5, SUMMARY, TAGS))
    const text = textOf(html)
    expect(text).toContain(SUMMARY)
    expect(html).toContain('#시험긍정')
    expect(html).toContain('#시험부정')
    expect(text).not.toContain('30건')
    expect(text).not.toContain('요약을 만들기엔')
    expect(text).not.toContain('리뷰가 적어요')
  })

  it('30건이어도 서버가 요약을 주지 않았으면 요약을 지어내지 않는다. 리뷰가 적다고도 하지 않는다', () => {
    const html = render(aspect('story', 20, 5, 5))
    const text = textOf(html)
    expect(text).toContain(NO_SUMMARY)
    expect(text).not.toContain('제공할 수 없')
    expect(text).not.toContain('리뷰가 적어')
    expect(text).not.toContain('만들지 못했')
    expect(text).not.toContain('AI가 리뷰를 읽고 만든 요약')
    expect(html).not.toContain('atags')
  })

  it('요약과 태그는 따로 판단한다: 요약이 없어도 태그는 보이고, 태그가 없어도 요약은 보인다', () => {
    const tagsOnly = render(aspect('story', 5, 2, 3, null, TAGS))
    expect(textOf(tagsOnly)).toContain(NO_SUMMARY)
    expect(tagsOnly).toContain('<span class="atag pos">#시험긍정</span>')
    expect(tagsOnly).toContain('<span class="atag neg">#시험부정</span>')
    const summaryOnly = render(aspect('story', 5, 2, 3, SUMMARY, null))
    expect(textOf(summaryOnly)).toContain(SUMMARY)
    expect(summaryOnly).not.toContain('atags')
    // 태그가 한쪽만 있으면 그쪽만, 둘 다 빈 목록이면 태그 줄이 없다
    const onePos = render(aspect('story', 26, 0, 2, SUMMARY, { positive: ['#한쪽'], negative: [] }))
    expect(onePos).toContain('<span class="atag pos">#한쪽</span>')
    expect(onePos).not.toContain('atag neg')
    expect(render(aspect('story', 26, 0, 2, SUMMARY, { positive: [], negative: [] }))).not.toContain('atags')
  })

  it('3~9건인데 서버 요약이 없으면 요약을 지어내지 않고, 이유를 단정하지 않는다', () => {
    const html = render(aspect('story', 3, 0, 2))
    const text = textOf(html)
    expect(text).toContain(NO_SUMMARY)
    expect(text).not.toContain('제공할 수 없')
    expect(text).not.toContain('요약을 만들기엔')
    expect(text).not.toContain('만들지 못했')
    expect(html).not.toContain('%')
  })

  it('서버 태그에 글자가 아닌 값이 섞여 있으면 글자만 쓴다', () => {
    const html = render(aspect('story', 5, 2, 3, SUMMARY, { positive: [3, '', '#남는태그'], negative: null } as unknown as AspectTags))
    expect(html.match(/class="atag [a-z]+">([^<]*)</g)).toEqual(['class="atag pos">#남는태그<'])
  })
})

describe('게임 요약 카드: 요약 3건, 태그 10건, 비율 10건', () => {
  const prefs = { positive: ['story', 'control_combat'] as [AspectId, AspectId], negative: ['difficulty', 'rules'] as [AspectId, AspectId] }
  const renderMine = (aspects: AnalysisAspect[]) =>
    renderToStaticMarkup(
      <MemoryRouter>
        <MyCriteriaView appId={7} preferences={prefs} aspects={aspects} />
      </MemoryRouter>,
    )
  const cardOf = (html: string, id: AspectId) => {
    const start = html.lastIndexOf('<a ', html.indexOf(`aspect=${id}"`))
    return html.slice(start, html.indexOf('</a>', start) + 4)
  }
  const card = (a: AnalysisAspect) => cardOf(renderMine([a]), a.aspect_id)

  it('2건: 서버가 요약을 줘도 보이지 않는다. 비율 안내와 "평가 3건부터 요약을 보여줘요."를 적는다', () => {
    for (const id of ['story', 'difficulty'] as const) {
      const html = card(aspect(id, 1, 0, 1, SUMMARY, TAGS))
      const text = textOf(html)
      expect(text).not.toContain(SUMMARY)
      expect(text).not.toContain('#시험')
      expect(text).toContain('아직 리뷰가 적어요')
      expect(text).toContain('이 요소를 평가한 리뷰가 2건뿐이에요. 10건 이상 모이면 비율을 보여드려요.')
      expect(count(text, SUMMARY_FROM)).toBe(1)
      expect(text).not.toContain('30건')
      expect(html).not.toContain('%')
    }
  })

  it('3건: 서버 요약이 보인다. 퍼센트와 태그는 없고, 안내는 비율에 한정한다', () => {
    for (const id of ['story', 'difficulty'] as const) {
      const html = card(aspect(id, 2, 0, 1, SUMMARY, TAGS))
      const text = textOf(html)
      expect(html).toContain(`<span class="rsumtext">${SUMMARY}</span>`)
      expect(html).toContain('aria-label="평가 3건, 리뷰 적음"')
      expect(html).not.toContain('%')
      expect(html).not.toContain('rtags')
      expect(text).not.toContain('#시험')
      expect(count(text, `${RATIO_FROM}.`)).toBe(1)
      expect(text).not.toContain('요약을 보여줘요')
      expect(text).not.toContain('30건')
      expect(text).toContain('평가 3건 · 긍정 2 · 부정 1 · 근거 리뷰 보기')
    }
  })

  it('9건: 요약은 보이고 태그와 퍼센트는 없다', () => {
    const html = card(aspect('story', 5, 2, 2, SUMMARY, TAGS))
    expect(textOf(html)).toContain(SUMMARY)
    expect(html).not.toContain('rtags')
    expect(html).not.toContain('%')
    expect(html).toContain('aria-label="평가 9건, 리뷰 적음"')
  })

  it('10건: 요약, 태그, 퍼센트가 모두 나온다. 작은 표본 안내는 없다', () => {
    const html = card(aspect('story', 5, 2, 3, SUMMARY, TAGS))
    const text = textOf(html)
    expect(text).toContain(SUMMARY)
    expect(html).toContain('<span class="pos">#시험긍정</span>')
    expect(html).toContain('<span class="neg">#시험부정</span>')
    expect(html).toContain('aria-label="긍정 5건, 평가 10건"')
    expect(text).toContain('50%')
    expect(html).not.toContain('nosum')
    // 태그는 요약 문장 아래에 둔다
    expect(html.indexOf(SUMMARY)).toBeLessThan(html.indexOf('class="rtags"'))
  })

  it('29건: 서버가 준 요약과 태그가 보인다. "30건부터"라는 안내가 없다', () => {
    const html = card(aspect('story', 20, 4, 5, SUMMARY, TAGS))
    const text = textOf(html)
    expect(text).toContain(SUMMARY)
    expect(text).toContain('#시험긍정')
    expect(text).toContain('#시험부정')
    expect(text).not.toContain('30건')
    expect(html).not.toContain('nosum')
    expect(html).toContain('aria-label="긍정 20건, 평가 29건"')
  })

  it('30건이어도 서버 요약이 없으면 판정 문구와 건수만 보인다. 요약을 지어내지 않는다', () => {
    const html = card(aspect('story', 20, 5, 5))
    const text = textOf(html)
    expect(text).toContain('기대해도 좋아요')
    expect(text).toContain('30건 중 20건이 긍정')
    expect(text).not.toContain('요약')
    expect(html).not.toContain('rsum')
    expect(html).not.toContain('nosum')
  })

  it('10~29건인데 서버 요약이 없으면 판정 문구와 건수만 보인다. 이유를 적지 않는다', () => {
    for (const [p, u, g] of [[3, 3, 4], [20, 4, 5]] as const) {
      const html = card(aspect('story', p, u, g))
      const text = textOf(html)
      expect(text).not.toContain('요약')
      expect(text).not.toContain('리뷰가 적')
      expect(html).not.toContain('nosum')
    }
  })

  it('요약과 태그는 따로 판단한다: 요약이 없어도 서버가 준 태그는 판정 문구 아래에 보인다', () => {
    const html = card(aspect('story', 5, 2, 3, null, TAGS))
    const text = textOf(html)
    expect(text).toContain('좋다는 평가가 더 많아요')
    expect(text).toContain('10건 중 5건이 긍정')
    expect(html).toContain('<span class="pos">#시험긍정</span>')
    expect(html).toContain('<span class="neg">#시험부정</span>')
    expect(html.indexOf('10건 중 5건이 긍정')).toBeLessThan(html.indexOf('class="rtags"'))
    // 태그가 없어도 요약은 보인다
    const summaryOnly = card(aspect('story', 5, 2, 3, SUMMARY, null))
    expect(textOf(summaryOnly)).toContain(SUMMARY)
    expect(summaryOnly).not.toContain('rtags')
  })

  it('3~9건인데 서버 요약이 없으면 비율 안내만 적는다. 요약이 없는 이유를 적지 않는다', () => {
    const html = card(aspect('story', 3, 0, 2))
    const text = textOf(html)
    expect(text).toContain('아직 리뷰가 적어요')
    expect(text).toContain('이 요소를 평가한 리뷰가 5건뿐이에요. 10건 이상 모이면 비율을 보여드려요.')
    expect(text).not.toContain('요약')
    expect(html).not.toContain('%')
  })
})
