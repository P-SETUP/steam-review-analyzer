import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { INTRO_COVERS } from '../constants/introCovers'
import { IntroScreen } from './IntroScreen'

// 첫 방문 소개 화면(2026-12-13 FE 담당자 결정): 제목·설명·버튼 문구는 확정된 것이라 글자 그대로 본다.
// 정적 렌더링으로 글자와 순서를 본다. 버튼을 눌러 선호도 창이 열리는 것, 재방문, 배치는 브라우저 검사에서 본다.

const TITLE = '내 취향에 맞는 게임, 리뷰로 찾자'
const DESC = '스토리는 중요하고, 최적화는 걱정된다면? 내가 고른 요소에 대한 Steam 리뷰를 바탕으로 게임을 추천해 드려요. 추천 이유는 실제 리뷰에서 확인할 수 있어요.'
const BUTTON = '내 기준으로 게임 찾기'

const render = (query?: string) => renderToStaticMarkup(<IntroScreen onStart={() => {}} query={query} />)
const textOf = (html: string) => html.replace(/<[^>]+>/g, '')
const count = (text: string, part: string) => text.split(part).length - 1

describe('첫 방문 소개 화면: 확정 문구', () => {
  it('제목은 h1 하나이고 글자가 확정 문구와 같다. 뜻이 이어지는 두 덩어리로 나뉜다', () => {
    const html = render()
    const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/g) ?? []
    expect(h1).toHaveLength(1)
    const title = h1[0] ?? ''
    expect(textOf(title)).toBe(TITLE)
    expect(title).toContain('<span>내 취향에 맞는 게임,</span>')
    expect(title).toContain('<span>리뷰로 찾자</span>')
  })

  it('설명 글자가 확정 문구와 같다', () => {
    const html = render()
    const desc = html.match(/<p class="introdesc">([\s\S]*?)<\/p>/)
    expect(desc).not.toBeNull()
    expect(textOf(desc![1])).toBe(DESC)
  })

  it('버튼은 하나이고 글자가 확정 문구와 같다. 기존 주요 버튼 모양(papply)을 쓴다', () => {
    const html = render()
    const buttons = html.match(/<button[^>]*>[\s\S]*?<\/button>/g) ?? []
    expect(buttons).toHaveLength(1)
    const button = buttons[0] ?? ''
    expect(textOf(button)).toBe(BUTTON)
    expect(button).toContain('type="button"')
    expect(button).toContain('class="papply"')
  })

  it('순서는 제목 → 설명 → 버튼 → 게임 표지다', () => {
    const html = render()
    const at = ['<h1', 'class="introdesc"', '<button', 'class="introcovers"'].map((part) => html.indexOf(part))
    expect(at.every((i) => i >= 0)).toBe(true)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
  })

  it('예전 시작 화면의 제목·단계 안내·버튼 문구가 남지 않는다', () => {
    const html = render()
    const text = textOf(html)
    expect(text).not.toContain('어떤 게임을 찾고 있나요?')
    expect(text).not.toContain('기준 네 가지만 고르면')
    expect(text).not.toContain('내 기준 고르기')
    expect(text).not.toContain('시작하기')
    expect(html).not.toContain('onbsteps')
    expect(count(text, BUTTON)).toBe(1)
  })
})

describe('첫 방문 소개 화면: 게임 표지', () => {
  it('표지는 P의 거짓, 사이버펑크 2077, 카운터 스트라이크 2 순서로 세 장이다', () => {
    expect(INTRO_COVERS.map((cover) => cover.appId)).toEqual([1627720, 1091500, 730])
    const html = render()
    const imgs = html.match(/<img[^>]*>/g) ?? []
    expect(imgs).toHaveLength(3)
    INTRO_COVERS.forEach((cover, i) => {
      expect(imgs[i]).toContain(`src="${cover.src}"`)
      expect(imgs[i]).toContain(`alt="${cover.name}"`)
      // 프로젝트가 이미 쓰는 Steam 대표 이미지 주소(서버 image_url과 같은 모양)
      expect(cover.src).toBe(`https://cdn.cloudflare.steamstatic.com/steam/apps/${cover.appId}/header.jpg`)
    })
  })

  it('표지는 누를 수 없는 그림이다: 링크·버튼 안에 있지 않고, 순위·점수·추천 배지가 없다', () => {
    const html = render()
    const covers = html.slice(html.indexOf('class="introcovers"'))
    expect(covers).not.toContain('<a ')
    expect(covers).not.toContain('<button')
    expect(covers).not.toContain('role="button"')
    expect(covers).not.toContain('tabindex')
    const text = textOf(covers)
    expect(text).not.toMatch(/\d+위|\d+(\.\d+)?점|추천/)
  })

  it('첫 표지는 넓은 칸이고 나머지 둘은 나란한 칸이다', () => {
    const html = render()
    // 묶음(introcovers)이 아니라 칸(introcover, introcover wide)만 센다
    const cells = html.match(/class="introcover( wide)?"/g) ?? []
    expect(cells).toEqual(['class="introcover wide"', 'class="introcover"', 'class="introcover"'])
  })
})

describe('첫 방문 소개 화면: 검색어를 달고 들어온 경우', () => {
  it('검색어가 있으면 기준을 고른 뒤에 보여 준다는 안내가 버튼 뒤에 하나 있다(기존 동작 유지)', () => {
    const html = render('거짓')
    expect(textOf(html)).toContain('‘거짓’ 검색 결과는 기준을 고른 뒤에 보여드려요.')
    expect(html.indexOf('class="onbq"')).toBeGreaterThan(html.indexOf('<button'))
    expect(render()).not.toContain('onbq')
  })
})
