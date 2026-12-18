import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ReviewText } from '../components/reviews/ReviewText'
import { findEvidence, markSegments } from './evidence'
import { parseSteamMarkup, toPlainText } from './steamMarkup'

/** 강조된 글자만 이어 붙인다. 강조 위치가 실제 원문 위치인지 볼 때 쓴다. */
function markedText(text: string, evidence: string[]) {
  const segments = parseSteamMarkup(text)
  const match = findEvidence(toPlainText(segments), evidence)
  const pieces = markSegments(segments, match.ranges)
  return { marked: pieces.filter((piece) => piece.marked).map((piece) => piece.text), pieces, match }
}

describe('근거 구절 위치 찾기', () => {
  it('줄바꿈과 공백이 달라도 원문의 실제 위치를 강조한다', () => {
    const text = '최악\n몹들은 팝핀 추면서\n때릴까 말까 하고 있고\n암기게임임'
    const { marked, match } = markedText(text, ['팝핀 추면서 때릴까 말까'])
    expect(match.unmatched).toEqual([])
    expect(marked.join('')).toBe('팝핀 추면서\n때릴까 말까')
    const [start, end] = match.ranges[0]
    expect(text.slice(start, end)).toBe('팝핀 추면서\n때릴까 말까')
  })

  it('원문에 공백이 더 있거나 근거에 공백이 더 있어도 찾는다', () => {
    expect(markedText('조작이 어려워요 \n\n튜토리얼이 필요해요', ['조작이 어려워요 튜토리얼이 필요해요']).marked.join('')).toBe(
      '조작이 어려워요 \n\n튜토리얼이 필요해요',
    )
    expect(markedText('조작이손에 잘 붙어요', ['조작이 손에  잘 붙어요']).marked.join('')).toBe('조작이손에 잘 붙어요')
  })

  it('근거 구절이 여러 개면 각각 강조한다', () => {
    const { marked, match } = markedText('그래픽이 예뻐요. 버그가 많아요. 음악이 좋아요.', ['음악이 좋아요', '그래픽이 예뻐요'])
    expect(marked).toEqual(['그래픽이 예뻐요', '음악이 좋아요'])
    expect(match.ranges).toHaveLength(2)
  })

  it('겹치는 근거 구절은 한 범위로 합친다', () => {
    const { match, marked } = markedText('버그가 정말 많아요', ['버그가 정말', '정말 많아요'])
    expect(match.ranges).toEqual([[0, 10]])
    expect(marked.join('')).toBe('버그가 정말 많아요')
  })

  it('원문에 없는 근거 구절은 강조하지 않고 unmatched로 돌려준다', () => {
    const { marked, match } = markedText('그래픽이 예뻐요.', ['서버가 불안정해요'])
    expect(marked).toEqual([])
    expect(match.ranges).toEqual([])
    expect(match.unmatched).toEqual(['서버가 불안정해요'])
  })

  it('빈 근거 구절은 무시한다', () => {
    const { match } = markedText('그래픽이 예뻐요.', ['', '   '])
    expect(match).toEqual({ ranges: [], unmatched: [] })
  })
})

describe('Steam 마크업', () => {
  it('중첩 마크업을 풀고 속성을 유지한다', () => {
    const segments = parseSteamMarkup('[h2]제목 [b]굵게[/b][/h2]본문 [i][u]겹침[/u][/i]')
    expect(toPlainText(segments)).toBe('제목 굵게본문 겹침')
    expect(segments.find((segment) => segment.text === '굵게')).toMatchObject({ bold: true, heading: true })
    expect(segments.find((segment) => segment.text === '겹침')).toMatchObject({ italic: true, underline: true, bold: false })
    expect(segments.find((segment) => segment.text === '본문 ')).toMatchObject({ bold: false, heading: false })
  })

  it('마크업을 가로지르는 근거 구절도 글자 기준으로 정확히 강조한다', () => {
    const { marked, pieces } = markedText("불쾌감은 모조리 [b]'소울이면 그래도 돼'[/b]로 퉁치니까", ["모조리 '소울이면 그래도 돼'로 퉁치니까"])
    expect(marked.join('')).toBe("모조리 '소울이면 그래도 돼'로 퉁치니까")
    expect(pieces.find((piece) => piece.text === "'소울이면 그래도 돼'")).toMatchObject({ bold: true, marked: true })
    expect(pieces[0]).toMatchObject({ text: '불쾌감은 ', marked: false })
  })

  it('알 수 없는 태그와 대괄호 글자는 지우지 않고 그대로 둔다', () => {
    const text = '[TEST] 게임 [foo]내용[/foo] [1] [테스트]'
    expect(toPlainText(parseSteamMarkup(text))).toBe(text)
  })

  it('링크·목록·표 태그는 지우고 글자만 남긴다', () => {
    expect(toPlainText(parseSteamMarkup('[url=https://example.com]여기[/url] 참고'))).toBe('여기 참고')
    expect(toPlainText(parseSteamMarkup('장점[list][*]하나[*]둘[/list]'))).toBe('장점\n• 하나\n• 둘')
  })

  it('짝이 맞지 않는 태그가 있어도 글자를 잃지 않는다', () => {
    expect(toPlainText(parseSteamMarkup('[b]굵게만 열림'))).toBe('굵게만 열림')
    expect(toPlainText(parseSteamMarkup('닫기만[/b] 있음'))).toBe('닫기만 있음')
  })

  it('noparse 안의 태그는 글자로 둔다', () => {
    expect(toPlainText(parseSteamMarkup('[noparse][b]그대로[/b][/noparse] 끝'))).toBe('[b]그대로[/b] 끝')
  })
})

describe('스포일러', () => {
  const text = '초반은 좋아요. [spoiler]마지막에 주인공이 배신해요[/spoiler] 그래도 추천.'

  it('가린 상태에서는 스포일러 글자를 화면에 넣지 않는다', () => {
    const html = renderToStaticMarkup(<ReviewText text={text} />)
    expect(html).not.toContain('주인공이 배신해요')
    expect(html).toContain('스포일러 · 눌러서 보기')
    expect(html).toContain('초반은 좋아요.')
  })

  it('근거 구절이 스포일러 안에 있어도 강조나 별도 문구로 노출하지 않는다', () => {
    const html = renderToStaticMarkup(<ReviewText text={text} evidence={['주인공이 배신해요']} tone="negative" />)
    expect(html).not.toContain('주인공이 배신해요')
    expect(html).not.toContain('<mark')
  })

  it('스포일러 경계에 걸친 근거는 바깥 부분만 강조한다', () => {
    const html = renderToStaticMarkup(<ReviewText text={text} evidence={['좋아요. 마지막에']} tone="positive" />)
    expect(html).toContain('<mark class="positive">좋아요. </mark>')
    expect(html).not.toContain('마지막에')
  })

  it('스포일러가 있는 리뷰에서 위치를 못 찾은 근거 구절은 글자를 보여 주지 않는다', () => {
    const html = renderToStaticMarkup(<ReviewText text={text} evidence={['주인공이 결국 배신']} />)
    expect(html).not.toContain('주인공이 결국 배신')
    expect(html).toContain('위치를 찾지 못한 근거 구절이 1개')
  })

  it('스포일러가 없는 리뷰에서 위치를 못 찾은 근거 구절은 강조 없이 따로 적는다', () => {
    const html = renderToStaticMarkup(<ReviewText text="그래픽이 예뻐요." evidence={['서버가 불안정해요']} />)
    expect(html).not.toContain('<mark')
    expect(html).toContain('<q>서버가 불안정해요</q>')
  })
})

describe('안전한 렌더링', () => {
  it('원문의 HTML·스크립트는 요소가 되지 않고 글자로만 나온다', () => {
    const text = '<script>alert(1)</script><img src=x onerror=alert(2)> [b]<i onclick="x()">굵게</i>[/b] [url=javascript:alert(3)]링크[/url]'
    const html = renderToStaticMarkup(<ReviewText text={text} evidence={['<script>alert(1)</script>']} tone="negative" />)
    expect(html).not.toMatch(/<script|<img|<i |<a |onerror=alert\(2\)>|href=/)
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(html).toContain('&lt;img src=x onerror=alert(2)&gt;')
    expect(html).not.toContain('javascript:')
  })

  it('근거 구절 문구의 HTML도 글자로만 나온다', () => {
    const html = renderToStaticMarkup(<ReviewText text="평범한 리뷰" evidence={['<img src=x onerror=alert(1)>']} />)
    expect(html).not.toContain('<img')
    expect(html).toContain('&lt;img')
  })
})
