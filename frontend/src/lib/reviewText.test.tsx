import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { Evidence } from '../api/types'
import { ReviewText, ReviewTextView } from '../components/reviews/ReviewText'
import { checkEvidence, markSegments } from './evidence'
import { openSpoilersFor, parseSteamMarkup, toPlainText } from './steamMarkup'

// 근거 구절 위치는 서버가 준 start·end를 쓴다(명세 1-10절). 위치는 마크업을 지우기 전 원문 기준, end 미포함, JS 문자열 인덱스.
// 2단계까지는 화면이 구절 글자로 원문을 다시 찾았다. 3단계에서 서버 위치를 쓰도록 바꾸며 아래 표시(3단계 다시 씀)한 8개를
// 같은 목적으로 다시 썼다(설계서 4-10절). 나머지 11개는 그대로다. 공백 차이를 무시하고 찾는 일은 서버가 한다(명세 215행).

/** 서버가 줄 근거 구절을 흉내 낸다: 원문에서 from 이후 처음 나온 곳의 위치. 원문을 잘라 낸 글자가 그대로 text가 된다 */
function at(text: string, phrase: string, from = 0): Evidence {
  const start = text.indexOf(phrase, from)
  if (start === -1) throw new Error(`시험 데이터 오류: '${phrase}'가 원문에 없음`)
  return { text: phrase, start, end: start + phrase.length }
}

/** 원문에서 [start, end)를 잘라 근거 구절을 만든다(명세 212행: text = 원문.slice(start, end)) */
function cut(text: string, start: number, end: number): Evidence {
  return { text: text.slice(start, end), start, end }
}

/** 강조된 글자만 모은다. 강조 위치가 실제 원문 위치인지 볼 때 쓴다 */
function markedText(text: string, evidence: Evidence[]) {
  const segments = parseSteamMarkup(text)
  const check = checkEvidence(text, evidence)
  const pieces = markSegments(segments, check.placed.map((item) => item.range))
  return { marked: pieces.filter((piece) => piece.marked).map((piece) => piece.text), pieces, check }
}

/** 구절 글자만으로 근거 구절을 만든다. 위치는 null(서버가 원문에서 못 찾은 경우, 명세 217행) */
function ev(...texts: string[]) {
  return texts.map((text) => ({ text, start: null, end: null }))
}

describe('근거 구절 위치 (서버 위치 사용, 명세 1-10절)', () => {
  it('(3단계 다시 씀) 서버 위치가 줄바꿈을 넘어도 원문의 그 범위를 그대로 강조한다', () => {
    const text = '최악\n몹들은 팝핀 추면서\n때릴까 말까 하고 있고\n암기게임임'
    const { marked, check } = markedText(text, [at(text, '팝핀 추면서\n때릴까 말까')])
    expect(check.unplaced).toEqual([])
    expect(check.invalid).toEqual([])
    expect(marked.join('')).toBe('팝핀 추면서\n때릴까 말까')
    const [start, end] = check.placed[0].range
    expect(text.slice(start, end)).toBe('팝핀 추면서\n때릴까 말까')
  })

  it('(3단계 다시 씀) 원문의 공백이 많아도 서버 위치대로 강조하고, 공백만 다른 글자는 다시 찾지 않는다', () => {
    const spaced = '조작이 어려워요 \n\n튜토리얼이 필요해요'
    expect(markedText(spaced, [cut(spaced, 0, spaced.length)]).marked.join('')).toBe('조작이 어려워요 \n\n튜토리얼이 필요해요')
    const tight = '조작이손에 잘 붙어요'
    expect(markedText(tight, [cut(tight, 0, tight.length)]).marked.join('')).toBe('조작이손에 잘 붙어요')
    // 위치는 맞는데 글자가 공백만 다르면(서버 계약 위반) 강조하지 않는다. 공백을 무시하고 다시 맞추지 않는다
    const loose = markedText(tight, [{ text: '조작이 손에  잘 붙어요', start: 0, end: tight.length }])
    expect(loose.marked).toEqual([])
    expect(loose.check.invalid).toHaveLength(1)
  })

  it('(3단계 다시 씀) 근거 구절이 여러 개면 각각 강조한다', () => {
    const text = '그래픽이 예뻐요. 버그가 많아요. 음악이 좋아요.'
    const { marked, check } = markedText(text, [at(text, '음악이 좋아요'), at(text, '그래픽이 예뻐요')])
    expect(marked).toEqual(['그래픽이 예뻐요', '음악이 좋아요'])
    expect(check.placed).toHaveLength(2)
  })

  it('(3단계 다시 씀) 겹치는 근거 구절은 겹친 글자를 한 번만 강조하고 빈틈 없이 이어 칠한다', () => {
    const text = '버그가 정말 많아요'
    const { marked, pieces } = markedText(text, [cut(text, 0, 6), cut(text, 4, 10)])
    expect(marked.join('')).toBe('버그가 정말 많아요')
    // 조각을 이어 붙이면 원문 그대로다(겹친 글자가 두 번 나오지 않는다)
    expect(pieces.map((piece) => piece.text).join('')).toBe(text)
    expect(pieces.every((piece) => piece.marked)).toBe(true)
    // 3단계 보완: 바꾸기 전 테스트가 보던 '한 범위로 합친다'를 되살린다(ISSUE-059). 강조가 한 덩어리여야 한다
    expect(pieces.map((piece) => [piece.text, piece.marked])).toEqual([[text, true]])
    const html = renderToStaticMarkup(<ReviewText text={text} evidence={[cut(text, 0, 6), cut(text, 4, 10)]} tone="negative" />)
    expect(html).toBe('<p class="review-text"><mark class="negative">버그가 정말 많아요</mark></p>')
  })

  it('같은 서식 안에서 겹친 두 구절은 강조 한 덩어리로 나온다', () => {
    const text = '단점: [b]버그가 정말 많아요[/b] 끝'
    const first = at(text, '버그가 정말')
    const second = at(text, '정말 많아요')
    const html = renderToStaticMarkup(<ReviewText text={text} evidence={[second, first]} tone="negative" />)
    expect(html.match(/<mark/g)).toHaveLength(1)
    expect(html).toContain('<mark class="negative"><span class="rt-b">버그가 정말 많아요</span></mark>')
    // 맞닿기만 한 두 구절(겹치지 않음)도 틈 없이 한 덩어리다
    const touching = renderToStaticMarkup(<ReviewText text={text} evidence={[at(text, '버그가 '), at(text, '정말 많아요')]} />)
    expect(touching.match(/<mark/g)).toHaveLength(1)
  })

  it('(3단계 다시 씀) 위치가 null인 구절은 강조하지 않고 위치 없는 구절로 돌려준다', () => {
    const { marked, check } = markedText('그래픽이 예뻐요.', ev('서버가 불안정해요'))
    expect(marked).toEqual([])
    expect(check.placed).toEqual([])
    expect(check.unplaced.map((item) => item.text)).toEqual(['서버가 불안정해요'])
  })

  it('(3단계 다시 씀) 빈 근거 구절은 위치가 있든 없든 무시한다', () => {
    const { check } = markedText('그래픽이 예뻐요.', [...ev('', '   '), { text: '', start: 2, end: 2 }])
    expect(check).toEqual({ placed: [], unplaced: [], invalid: [] })
  })

  it('시작 위치가 0인 구절도 강조한다', () => {
    const text = '최고의 게임이에요. 강추'
    const { marked, pieces } = markedText(text, [cut(text, 0, 9)])
    expect(marked).toEqual(['최고의 게임이에요'])
    expect(pieces[0]).toMatchObject({ text: '최고의 게임이에요', marked: true })
  })

  it('끝 위치는 포함하지 않는다(end = 원문 길이까지 허용)', () => {
    const text = '마지막 보스가 최고'
    expect(markedText(text, [cut(text, 8, 10)]).marked).toEqual(['최고'])
    expect(markedText(text, [cut(text, 0, 3)]).marked).toEqual(['마지막'])
  })

  it('같은 문장이 반복되면 서버가 준 한 곳만 칠하고 다시 찾지 않는다', () => {
    const text = '보스가 재밌어요. 진짜 보스가 재밌어요.'
    const first = markedText(text, [at(text, '보스가 재밌어요')])
    expect(first.marked).toEqual(['보스가 재밌어요'])
    expect(first.pieces.map((piece) => piece.text)).toEqual(['보스가 재밌어요', '. 진짜 보스가 재밌어요.'])
    // 서버가 둘째 위치를 주면 둘째만 칠한다
    const second = markedText(text, [at(text, '보스가 재밌어요', 1)])
    expect(second.pieces.map((piece) => [piece.text, piece.marked])).toEqual([
      ['보스가 재밌어요. 진짜 ', false],
      ['보스가 재밌어요', true],
      ['.', false],
    ])
  })

  it('이모지·줄바꿈·연속 공백이 있어도 JS 문자열 위치(UTF-16)대로 칠한다', () => {
    const text = '좋아요 😀😀\n\n  보스  전투가   최고 👍🏽 끝'
    const withEmoji = markedText(text, [at(text, '😀😀\n\n  보스')])
    expect(withEmoji.marked.join('')).toBe('😀😀\n\n  보스')
    const afterEmoji = markedText(text, [at(text, '전투가   최고 👍🏽')])
    expect(afterEmoji.marked.join('')).toBe('전투가   최고 👍🏽')
    // 이모지 반쪽에서 끝나는 위치는 잘라 낸 글자가 구절과 달라서 칠하지 않는다
    const start = text.indexOf('😀')
    const half = markedText(text, [{ text: '😀', start, end: start + 1 }])
    expect(half.marked).toEqual([])
    expect(half.check.invalid).toHaveLength(1)
  })

  it('목록·구분선을 풀 때 끼워 넣은 글자는 칠하지 않는다', () => {
    const text = '장점[list][*]타격감[*]보스 패턴[/list][hr]끝'
    const { marked, pieces } = markedText(text, [at(text, '타격감[*]보스')])
    expect(toPlainText(parseSteamMarkup(text))).toBe('장점\n• 타격감\n• 보스 패턴\n끝')
    expect(marked).toEqual(['타격감', '보스'])
    expect(pieces.find((piece) => piece.text === '\n• ')).toMatchObject({ marked: false })
  })

  it('한 구절이 다른 구절을 품어도 겹친 글자를 한 번만 칠한다', () => {
    const text = '타격감이 정말 좋은 게임'
    const { marked, pieces } = markedText(text, [at(text, '타격감이 정말 좋은'), at(text, '정말')])
    expect(marked.join('')).toBe('타격감이 정말 좋은')
    expect(pieces.map((piece) => piece.text).join('')).toBe(text)
    expect(pieces.filter((piece) => piece.marked)).toHaveLength(1)
  })
})

describe('위치가 맞지 않는 근거 구절 (지어내지 않고, 고쳐 쓰지 않는다)', () => {
  const text = '보스전이 정말 재밌어요'
  const reasons = (evidence: Evidence[]) => checkEvidence(text, evidence).invalid.map((item) => item.reason)

  it('범위를 넘는 위치, 거꾸로 된 위치, 빈 범위는 칠하지 않는다', () => {
    expect(reasons([{ text: '재밌어요', start: 8, end: 99 }])).toEqual(['out-of-range'])
    expect(reasons([{ text: '보스', start: -1, end: 1 }])).toEqual(['out-of-range'])
    expect(reasons([{ text: '보스', start: 2, end: 0 }])).toEqual(['reversed'])
    expect(reasons([{ text: '보스', start: 3, end: 3 }])).toEqual(['reversed'])
  })

  it('정수가 아니거나 한쪽만 null이면 칠하지 않는다', () => {
    expect(reasons([{ text: '보스', start: 0.5, end: 2 }])).toEqual(['not-integer'])
    expect(reasons([{ text: '보스', start: 0, end: null }])).toEqual(['partial-null'])
    expect(reasons([{ text: '보스', start: null, end: 2 }])).toEqual(['partial-null'])
  })

  it('잘라 낸 원문이 구절과 다르면 칠하지 않는다(다른 곳에 같은 글자가 있어도 옮기지 않는다)', () => {
    const check = checkEvidence(text, [{ text: '재밌어요', start: 0, end: 4 }])
    expect(check.placed).toEqual([])
    expect(check.invalid).toEqual([{ evidence: { text: '재밌어요', start: 0, end: 4 }, reason: 'text-mismatch' }])
  })

  it('맞는 구절과 틀린 구절이 섞이면 맞는 것만 칠한다', () => {
    const { marked, check } = markedText(text, [at(text, '보스전이'), { text: '없는 말', start: 5, end: 7 }])
    expect(marked).toEqual(['보스전이'])
    expect(check.invalid).toHaveLength(1)
  })

  it('화면에서는 위치가 틀린 구절을 강조하지 않고 위치 없는 구절처럼 따로 적는다', () => {
    const html = renderToStaticMarkup(<ReviewText text={text} evidence={[{ text: '재밌어요', start: 0, end: 4 }]} />)
    expect(html).not.toContain('<mark')
    expect(html).toContain('<q>재밌어요</q>')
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

  it('(3단계 다시 씀) 마크업을 가로지르는 근거 구절도 원문 위치를 화면 글자 위치로 옮겨 정확히 강조한다', () => {
    const text = "아쉬움은 전부 [b]'원래 이런 게임'[/b]이라며 넘기니까"
    const { marked, pieces } = markedText(text, [at(text, "전부 [b]'원래 이런 게임'[/b]이라며 넘기니까")])
    expect(marked.join('')).toBe("전부 '원래 이런 게임'이라며 넘기니까")
    expect(pieces.find((piece) => piece.text === "'원래 이런 게임'")).toMatchObject({ bold: true, marked: true })
    expect(pieces[0]).toMatchObject({ text: '아쉬움은 ', marked: false })
  })

  it('마크업 앞·안·뒤의 구절은 각각 그 글자만 칠한다', () => {
    const text = '앞부분 [b]굵은 부분[/b] 뒷부분'
    expect(markedText(text, [at(text, '앞부분')]).marked).toEqual(['앞부분'])
    expect(markedText(text, [at(text, '굵은')]).marked).toEqual(['굵은'])
    expect(markedText(text, [at(text, '뒷부분')]).marked).toEqual(['뒷부분'])
    // 태그 글자만 가리키는 위치는 화면에 칠할 글자가 없다
    expect(markedText(text, [at(text, '[b]')]).marked).toEqual([])
  })

  it('조각마다 원문 위치를 갖고, 풀면서 끼워 넣은 글자는 위치가 없다', () => {
    const text = 'a[b]bc[/b][*]d'
    const segments = parseSteamMarkup(text)
    expect(segments.map((segment) => [segment.text, segment.sourceStart])).toEqual([
      ['a', 0],
      ['bc', 4],
      ['\n• ', null],
      ['d', 13],
    ])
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

  it('소문자로 바꾸면 길이가 달라지는 글자(İ)가 앞에 있어도 noparse의 끝을 정확히 찾는다', () => {
    const text = 'İİ[noparse]ab[/NoParse]cd'
    const segments = parseSteamMarkup(text)
    expect(toPlainText(segments)).toBe('İİabcd')
    expect(segments.map((segment) => [segment.text, segment.sourceStart])).toEqual([
      ['İİ', 0],
      ['ab', 11],
      ['cd', 23],
    ])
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
    const html = renderToStaticMarkup(<ReviewText text={text} evidence={ev('주인공이 배신해요')} tone="negative" />)
    expect(html).not.toContain('주인공이 배신해요')
    expect(html).not.toContain('<mark')
  })

  it('위치가 있는 근거 구절이 스포일러 안에 있어도 가린 동안에는 글자를 내보내지 않는다', () => {
    const html = renderToStaticMarkup(<ReviewText text={text} evidence={[at(text, '주인공이 배신해요')]} tone="negative" />)
    expect(html).not.toContain('주인공이 배신해요')
    expect(html).not.toContain('<mark')
    expect(html).not.toContain('<q>')
  })

  it('스포일러 안의 구절은 조각에 강조로 남아 있어 펼치면 칠해진 채 보인다', () => {
    const { pieces } = markedText(text, [at(text, '주인공이 배신해요')])
    expect(pieces.find((piece) => piece.text === '주인공이 배신해요')).toMatchObject({ marked: true, spoiler: 1 })
  })

  it('(3단계 다시 씀) 스포일러 경계에 걸친 근거는 바깥 부분만 강조한다', () => {
    const html = renderToStaticMarkup(<ReviewText text={text} evidence={[at(text, '좋아요. [spoiler]마지막에')]} tone="positive" />)
    expect(html).toContain('<mark class="positive">좋아요. </mark>')
    expect(html).not.toContain('마지막에')
  })

  it('스포일러가 있는 리뷰에서 위치를 못 찾은 근거 구절은 글자를 보여 주지 않는다', () => {
    const html = renderToStaticMarkup(<ReviewText text={text} evidence={ev('주인공이 결국 배신')} />)
    expect(html).not.toContain('주인공이 결국 배신')
    expect(html).toContain('위치를 찾지 못한 근거 구절이 1개')
  })

  it('스포일러가 있는 리뷰에서 위치가 틀린 근거 구절도 글자를 보여 주지 않는다', () => {
    const html = renderToStaticMarkup(<ReviewText text={text} evidence={[{ text: '주인공이 결국 배신', start: 0, end: 3 }]} />)
    expect(html).not.toContain('주인공이 결국 배신')
    expect(html).not.toContain('<mark')
    expect(html).toContain('위치를 찾지 못한 근거 구절이 1개')
  })

  it('스포일러가 없는 리뷰에서 위치를 못 찾은 근거 구절은 강조 없이 따로 적는다', () => {
    const html = renderToStaticMarkup(<ReviewText text="그래픽이 예뻐요." evidence={ev('서버가 불안정해요')} />)
    expect(html).not.toContain('<mark')
    expect(html).toContain('<q>서버가 불안정해요</q>')
  })

  it('noparse 앞에 İ가 여러 개 있어도 뒤따르는 스포일러가 가려진다', () => {
    const tricky = 'İİİİİİİİİ [noparse]x[/noparse][spoiler]범인은 집사[/spoiler]'
    const html = renderToStaticMarkup(<ReviewText text={tricky} />)
    expect(html).not.toContain('범인은 집사')
    expect(html).toContain('스포일러 · 눌러서 보기')
    expect(parseSteamMarkup(tricky).find((segment) => segment.text === '범인은 집사')).toMatchObject({ spoiler: 1 })
  })

  it('A 리뷰에서 연 스포일러는 B 리뷰로 바뀐 첫 화면부터 닫혀 있다', () => {
    const a = '초반 [spoiler]범인은 집사[/spoiler]'
    const b = '중반 [spoiler]주인공이 죽어요[/spoiler]'
    const opened = { text: a, ids: new Set([1]) }
    // 같은 리뷰면 연 상태 그대로
    expect([...openSpoilersFor(opened, a)]).toEqual([1])
    // 리뷰 글이 바뀌면 그 화면을 그리는 순간부터 닫힘(나중에 지우는 방식이 아니다)
    expect([...openSpoilersFor(opened, b)]).toEqual([])
    const html = renderToStaticMarkup(<ReviewTextView text={b} evidence={[]} tone="neutral" open={openSpoilersFor(opened, b)} onReveal={() => {}} />)
    expect(html).not.toContain('주인공이 죽어요')
    expect(html).toContain('스포일러 · 눌러서 보기')
  })

  it('펼친 스포일러는 글자가 보이고, 그 안의 근거 구절은 칠해진 채 나온다', () => {
    const html = renderToStaticMarkup(<ReviewTextView text={text} evidence={[at(text, '주인공이 배신해요')]} tone="negative" open={new Set([1])} onReveal={() => {}} />)
    expect(html).toContain('<span class="spoiler-open">마지막에 <mark class="negative">주인공이 배신해요</mark></span>')
    expect(html).not.toContain('눌러서 보기')
  })

  it('위치가 틀리거나 없는 구절 자체에 [spoiler]가 들어 있으면 원문 아래에 글자를 적지 않는다', () => {
    const plain = '평범한 리뷰예요'
    const cases: Evidence[] = [
      { text: '결말은 [spoiler]범인이 집사[/spoiler]', start: 0, end: 3 },
      { text: '결말은 [SPOILER]범인이 집사', start: null, end: null },
      { text: '범인이 집사[/spoiler] 그래서', start: 99, end: 120 },
    ]
    for (const item of cases) {
      const html = renderToStaticMarkup(<ReviewText text={plain} evidence={[item, ...ev('서버가 불안정해요')]} />)
      expect(html).not.toContain('범인이 집사')
      expect(html).not.toContain('결말은')
      expect(html).toContain('<q>서버가 불안정해요</q>')
      expect(html).toContain('스포일러 표시가 들어 있는 근거 구절 1개는 표시하지 않아요')
    }
  })

  it('따로 적는 구절은 마크업 기호를 빼고 적는다', () => {
    const html = renderToStaticMarkup(<ReviewText text="평범한 리뷰예요" evidence={[{ text: '[b]보스[/b]가 최고', start: 0, end: 3 }]} />)
    expect(html).toContain('<q>보스가 최고</q>')
    expect(html).not.toContain('[b]')
  })
})

describe('근거 구절이 없는 리뷰', () => {
  it('강조도 따로 적는 문구도 없이 원문만 보인다', () => {
    const html = renderToStaticMarkup(<ReviewText text="[b]타격감[/b]이 좋아요" evidence={[]} />)
    expect(html).toBe('<p class="review-text"><span class="rt-b">타격감</span>이 좋아요</p>')
  })
})

describe('안전한 렌더링', () => {
  it('원문의 HTML·스크립트는 요소가 되지 않고 글자로만 나온다', () => {
    const text = '<script>alert(1)</script><img src=x onerror=alert(2)> [b]<i onclick="x()">굵게</i>[/b] [url=javascript:alert(3)]링크[/url]'
    const html = renderToStaticMarkup(<ReviewText text={text} evidence={ev('<script>alert(1)</script>')} tone="negative" />)
    expect(html).not.toMatch(/<script|<img|<i |<a |onerror=alert\(2\)>|href=/)
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(html).toContain('&lt;img src=x onerror=alert(2)&gt;')
    expect(html).not.toContain('javascript:')
  })

  it('근거 구절 문구의 HTML도 글자로만 나온다', () => {
    const html = renderToStaticMarkup(<ReviewText text="평범한 리뷰" evidence={ev('<img src=x onerror=alert(1)>')} />)
    expect(html).not.toContain('<img')
    expect(html).toContain('&lt;img')
  })
})

// ---------- 4단계에서 더한 것 ----------

describe('고른 구절 표시(v3 577행: 고른 구절의 강조에만 picked)', () => {
  const text = '보스전은 재밌어요. 그런데 맵이 헷갈려요.'
  const first = at(text, '보스전은 재밌어요')
  const second = at(text, '맵이 헷갈려요')

  it('고른 구절의 강조에만 picked가 붙는다', () => {
    const html = renderToStaticMarkup(<ReviewText text={text} evidence={[first, second]} tone="negative" picked={second} />)
    expect(html).toContain('<mark class="negative">보스전은 재밌어요</mark>')
    expect(html).toContain('<mark class="negative picked">맵이 헷갈려요</mark>')
    expect(html.match(/picked/g)).toHaveLength(1)
  })

  it("picked가 'all'이면 모든 강조에 붙는다(보통 구절 줄은 한 리뷰의 구절을 모두 함께 고른다)", () => {
    const html = renderToStaticMarkup(<ReviewText text={text} evidence={[first, second]} tone="neutral" picked="all" />)
    expect(html.match(/class="neutral picked"/g)).toHaveLength(2)
  })

  it('고른 구절을 주지 않으면 picked가 없다(기존 모습 그대로)', () => {
    expect(renderToStaticMarkup(<ReviewText text={text} evidence={[first, second]} tone="positive" />)).not.toContain('picked')
  })

  it('위치가 없는 구절을 골랐으면 아무 강조에도 picked가 붙지 않는다(위치를 지어내지 않는다)', () => {
    const lost = { text: '맵이 헷갈려요', start: null, end: null }
    const html = renderToStaticMarkup(<ReviewText text={text} evidence={[first, lost]} tone="negative" picked={lost} />)
    expect(html).not.toContain('picked')
    expect(html).toContain('<mark class="negative">보스전은 재밌어요</mark>')
  })

  it('가려진 스포일러 안의 구절을 골라도 글자가 드러나지 않는다', () => {
    const spoiler = '좋아요 [spoiler]결말이 슬퍼요[/spoiler]'
    const inside = at(spoiler, '결말이 슬퍼요')
    const html = renderToStaticMarkup(<ReviewText text={spoiler} evidence={[inside]} tone="positive" picked={inside} />)
    expect(html).not.toContain('결말이 슬퍼요')
    expect(html).toContain('스포일러 · 눌러서 보기')
  })

  // ---- 독립 검토(2026-12-13)에서 나온 경우 ----

  it('겹치는 두 구절: 강조는 한 덩어리로 이어지고, picked는 고른 구절의 범위에만 붙는다', () => {
    // A = '보스전은 재밌어요. 그런데'(0~14), B = '그런데 맵이 헷갈려요'(11~22). 11~14가 겹친다
    const a = cut(text, 0, 14)
    const b = cut(text, 11, 22)
    const pickB = renderToStaticMarkup(<ReviewText text={text} evidence={[a, b]} tone="negative" picked={b} />)
    expect(pickB).toContain('<mark class="negative">보스전은 재밌어요. </mark><mark class="negative picked">그런데 맵이 헷갈려요</mark>')
    const pickA = renderToStaticMarkup(<ReviewText text={text} evidence={[a, b]} tone="negative" picked={a} />)
    expect(pickA).toContain('<mark class="negative picked">보스전은 재밌어요. 그런데</mark><mark class="negative"> 맵이 헷갈려요</mark>')
  })

  it('맞닿은 두 구절: 뒤 구절을 고르면 뒤 구절에만 picked가 붙는다', () => {
    const a = cut(text, 0, 9)
    const b = cut(text, 9, 22)
    const html = renderToStaticMarkup(<ReviewText text={text} evidence={[a, b]} tone="positive" picked={b} />)
    expect(html).toContain('<mark class="positive">보스전은 재밌어요</mark><mark class="positive picked">. 그런데 맵이 헷갈려요</mark>')
    expect(html.match(/picked/g)).toHaveLength(1)
  })

  it('위치가 틀린 구절을 골랐으면, 같은 위치의 다른 구절이 있어도 picked가 붙지 않는다', () => {
    const good = cut(text, 0, 9)
    const wrong = { text: '원문과 다른 글자', start: 0, end: 9 }
    const html = renderToStaticMarkup(<ReviewText text={text} evidence={[good, wrong]} tone="positive" picked={wrong} />)
    expect(html).not.toContain('picked')
  })

  it('펼친 스포일러 안의 구절을 골랐으면 그 구절에 picked가 붙는다', () => {
    const spoiler = '좋아요 [spoiler]결말이 슬퍼요[/spoiler]'
    const inside = at(spoiler, '결말이 슬퍼요')
    const html = renderToStaticMarkup(<ReviewTextView text={spoiler} evidence={[inside]} tone="positive" picked={inside} open={new Set([1])} onReveal={() => {}} />)
    expect(html).toContain('<mark class="positive picked">결말이 슬퍼요</mark>')
  })
})
