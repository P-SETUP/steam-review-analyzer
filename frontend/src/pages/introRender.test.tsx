import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { INTRO_COLUMNS, INTRO_COVERS } from '../constants/introCovers'
import { IntroScreen } from './IntroScreen'

// 첫 방문 소개 화면(2026-12-13 FE 담당자 결정): 제목·설명·버튼 문구는 확정된 것이라 글자 그대로 본다.
// 정적 렌더링으로 글자와 순서를 본다. 버튼을 눌러 선호도 창이 열리는 것, 재방문, 배치는 브라우저 검사에서 본다.

const TITLE = '내 취향에 맞는 게임, 리뷰로 찾자'
const DESC = '스토리는 중요하고, 최적화는 걱정된다면? 내가 고른 요소에 대한 Steam 리뷰를 바탕으로 게임을 추천해 드려요. 추천 이유는 실제 리뷰에서 확인할 수 있어요.'
const BUTTON = '내 기준으로 게임 찾기'

const render = (query?: string) => renderToStaticMarkup(<IntroScreen onStart={() => {}} query={query} />)
const textOf = (html: string) => html.replace(/<[^>]+>/g, '')
const count = (text: string, part: string) => text.split(part).length - 1
// 정적 렌더링은 속성 안의 따옴표·&를 바꿔 적는다(Baldur's → Baldur&#x27;s). 비교할 때 되돌린다
const decode = (s: string) => s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
const altOf = (img: string) => decode(img.match(/alt="([^"]*)"/)?.[1] ?? '')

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

  // 2026-12-14 서현 결정: 첫 화면에서는 상단바를 숨기고(app.css) 로고 글자 SETUP_를 제목 바로 위에 하늘색으로 둔다
  it('제목 바로 위에 로고 글자 "SETUP_"가 하나 있다. 링크·버튼이 아닌 글자이고, 화면 읽기는 "SETUP"으로 읽는다', () => {
    const html = render()
    const brands = html.match(/<p class="introbrand">[\s\S]*?<\/p>/g) ?? []
    expect(brands).toHaveLength(1)
    const brand = brands[0] ?? ''
    expect(textOf(brand)).toBe('SETUP_')
    expect(brand).toBe('<p class="introbrand">SETUP<span aria-hidden="true">_</span></p>')
    // 글 묶음의 맨 앞, 제목 바로 앞
    expect(html.indexOf('<div class="introtext"><p class="introbrand">')).toBeGreaterThanOrEqual(0)
    expect(html.indexOf('</p><h1')).toBe(html.indexOf(brand) + brand.length - '</p>'.length)
    expect(brand).not.toContain('<a ')
    expect(brand).not.toContain('href')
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

// 2026-12-14 서현 결정: 참고 캡처처럼 세로 표지 15장(세 줄 × 5장, 가운데 줄을 엇갈림). 분석한 41개 게임 중 Steam 세로 그림이 있는 게임만.
// 이전(2026-12-13): 가로 대표 이미지 세 장(P의 거짓 크게, 아래에 사이버펑크 2077·카운터 스트라이크 2). 이 묶음의 예전 시험 두 개를 새 기준으로 바꿨다.
const COLUMNS = [
  [105600, 1086940, 2668510, 367520, 2246340],
  [1627720, 1245620, 1091500, 814380, 578080],
  [646570, 730, 553850, 2379780, 268910],
]
// 세로 그림(library_600x900)이 없어 빼기로 한 여섯 게임(2026-12-14 확인, 서현 결정)
const NO_PORTRAIT = [3764200, 2950790, 4115450, 4225980, 4019220, 4530370]

describe('첫 방문 소개 화면: 게임 표지', () => {
  it('표지는 세 줄에 5장씩 15장이고, 줄마다 정한 순서다', () => {
    expect(INTRO_COLUMNS.map((column) => column.map((cover) => cover.appId))).toEqual(COLUMNS)
    expect(INTRO_COVERS.map((cover) => cover.appId)).toEqual(COLUMNS.flat())
    const html = render()
    const imgs = html.match(/<img[^>]*>/g) ?? []
    expect(imgs).toHaveLength(15)
    INTRO_COVERS.forEach((cover, i) => {
      expect(imgs[i]).toContain(`src="${cover.src}"`)
      expect(altOf(imgs[i])).toBe(cover.name)
      // Steam 세로 표지(600×900). 서버 image_url(가로 header.jpg)과 다른 주소라 FE가 고정한 예시 그림이다
      expect(cover.src).toBe(`https://cdn.cloudflare.steamstatic.com/steam/apps/${cover.appId}/library_600x900.jpg`)
    })
  })

  it('예전 표지 세 장은 가장 잘 보이는 자리에 남는다: 가운데 줄 첫째 P의 거짓, 셋째 사이버펑크 2077, 오른쪽 줄 둘째 카운터 스트라이크 2', () => {
    expect(INTRO_COLUMNS[1][0]).toMatchObject({ appId: 1627720, name: 'P의 거짓', nameEn: 'Lies of P' })
    expect(INTRO_COLUMNS[1][2]).toMatchObject({ appId: 1091500, name: '사이버펑크 2077', nameEn: 'Cyberpunk 2077' })
    expect(INTRO_COLUMNS[2][1]).toMatchObject({ appId: 730, name: '카운터 스트라이크 2', nameEn: 'Counter-Strike 2' })
  })

  it('같은 게임이 두 번 나오지 않고, 세로 그림이 없는 게임·테스트 게임이 없다. 이름은 비어 있지 않다', () => {
    const ids = INTRO_COVERS.map((cover) => cover.appId)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.filter((id) => NO_PORTRAIT.includes(id))).toEqual([])
    expect(ids.filter((id) => id >= 9999000)).toEqual([])
    expect(INTRO_COVERS.every((cover) => cover.name.trim() !== '' && cover.nameEn.trim() !== '')).toBe(true)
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

  it('표지 묶음은 세 줄(introcol)이고, 줄마다 칸(introcover) 5개가 정한 게임 순서로 들어 있다. 넓은 칸은 없다', () => {
    const html = render()
    const covers = html.slice(html.indexOf('class="introcovers"'))
    const columns = covers.split('class="introcol"').slice(1)
    expect(columns).toHaveLength(3)
    columns.forEach((column, c) => {
      // 줄 안의 칸만 센다(다음 줄 앞까지)
      const cells = column.match(/class="introcover"/g) ?? []
      expect(cells).toHaveLength(5)
      const alts = [...column.matchAll(/alt="([^"]*)"/g)].map((m) => decode(m[1]))
      expect(alts).toEqual(INTRO_COLUMNS[c].map((cover) => cover.name))
    })
    expect(html).not.toContain('introcover wide')
  })

  // 그림을 못 불러왔을 때 영문 이름이 보이는 것은 브라우저 검사(가로채기)에서 본다
  it('표지 묶음 이름은 그대로 "SETUP에서 리뷰를 분석한 게임 예시"다', () => {
    const html = render()
    expect(html).toContain('class="introcovers" role="group" aria-label="SETUP에서 리뷰를 분석한 게임 예시"')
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
