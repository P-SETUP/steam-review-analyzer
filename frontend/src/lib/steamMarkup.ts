// Steam 리뷰 마크업([b], [h2], [spoiler] …)을 HTML로 넣지 않고 '글자 조각 + 속성' 목록으로 바꾼다.
// 화면은 이 조각을 React 요소로 그리므로 원문에 든 HTML·스크립트는 글자로만 보인다.

export interface Segment {
  text: string
  bold: boolean
  italic: boolean
  underline: boolean
  strike: boolean
  heading: boolean
  code: boolean
  quote: boolean
  /** 같은 번호끼리 하나의 스포일러 묶음. 스포일러가 아니면 null */
  spoiler: number | null
  /**
   * 이 조각의 첫 글자가 마크업을 지우기 전 원문에서 몇 번째인지(JS 문자열 인덱스). 조각 글자는 원문에서 이어진 한 덩어리다.
   * 마크업을 풀며 끼워 넣은 글자(목록의 '• ', 구분선의 줄바꿈)는 원문에 없으므로 null이다. 근거 구절 위치를 옮길 때 쓴다(명세 218행)
   */
  sourceStart: number | null
}

type StyleKey = 'bold' | 'italic' | 'underline' | 'strike' | 'heading' | 'code' | 'quote'

const STYLE_TAGS: Record<string, StyleKey> = {
  b: 'bold',
  i: 'italic',
  u: 'underline',
  strike: 'strike',
  h1: 'heading',
  h2: 'heading',
  h3: 'heading',
  code: 'code',
  quote: 'quote',
}

// 태그만 지우고 안의 글자는 남기는 Steam 태그. 링크는 주소로 이동시키지 않고 글자만 보여 준다.
const STRIP_TAGS = new Set(['url', 'list', 'olist', 'table', 'tr', 'th', 'td', 'img'])

const TAG = /\[(\/?)(\*|[a-z][a-z0-9]*)(?:=[^\]\n]*)?\]/gi
const NOPARSE_END = /\[\/noparse\]/gi
/** 글자에 스포일러 태그(여는 것이든 닫는 것이든)가 들어 있는지. 짝이 안 맞아도 잡는다 */
const SPOILER_TAG = /\[\/?spoiler(?:=[^\]\n]*)?\]/i

export function hasSpoilerTag(text: string): boolean {
  return SPOILER_TAG.test(text)
}

/** 목록에 없는 [태그]는 Steam 마크업이 아닐 수 있으므로 지우지 않고 글자 그대로 둔다. */
export function parseSteamMarkup(source: string): Segment[] {
  const segments: Segment[] = []
  const stack: string[] = []
  let spoilerCount = 0
  let currentSpoiler: number | null = null

  /** sourceStart: 원문에서 잘라 온 글자면 그 시작 위치, 끼워 넣은 글자면 null */
  const push = (text: string, sourceStart: number | null) => {
    if (!text) return
    const has = (key: StyleKey) => stack.some((name) => STYLE_TAGS[name] === key)
    segments.push({
      text,
      bold: has('bold'),
      italic: has('italic'),
      underline: has('underline'),
      strike: has('strike'),
      heading: has('heading'),
      code: has('code'),
      quote: has('quote'),
      spoiler: currentSpoiler,
      sourceStart,
    })
  }
  const endsWithNewline = () => {
    const last = segments[segments.length - 1]
    return !last || last.text.endsWith('\n')
  }

  let cursor = 0
  TAG.lastIndex = 0
  for (let match = TAG.exec(source); match; match = TAG.exec(source)) {
    const [raw, slash, rawName] = match
    const name = rawName.toLowerCase()
    const closing = slash === '/'
    push(source.slice(cursor, match.index), cursor)
    cursor = match.index + raw.length

    if (name === 'noparse' && !closing) {
      // 원문에서 바로 찾는다. 소문자로 바꾼 글에서 찾으면 'İ'처럼 길이가 달라지는 글자 때문에 위치가 밀린다(ISSUE-057)
      NOPARSE_END.lastIndex = cursor
      const close = NOPARSE_END.exec(source)
      const end = close ? close.index : -1
      push(source.slice(cursor, end === -1 ? source.length : end), cursor)
      cursor = end === -1 ? source.length : end + '[/noparse]'.length
      TAG.lastIndex = cursor
    } else if (name === 'noparse') {
      // 짝 없는 닫는 태그는 버린다
    } else if (name === '*') {
      if (closing) push(raw, match.index)
      else push(endsWithNewline() ? '• ' : '\n• ', null)
    } else if (name === 'hr') {
      if (!endsWithNewline()) push('\n', null)
    } else if (name in STYLE_TAGS || name === 'spoiler') {
      if (!closing) {
        if (name === 'spoiler' && !stack.includes('spoiler')) {
          spoilerCount += 1
          currentSpoiler = spoilerCount
        }
        stack.push(name)
      } else {
        const index = stack.lastIndexOf(name)
        if (index !== -1) stack.splice(index, 1)
        if (!stack.includes('spoiler')) currentSpoiler = null
      }
    } else if (!STRIP_TAGS.has(name)) {
      push(raw, match.index)
    }
  }
  push(source.slice(cursor), cursor)
  return segments
}

/** 어느 리뷰 글에서 어떤 스포일러 묶음을 펼쳤는지 */
export interface Revealed {
  text: string
  ids: ReadonlySet<number>
}

export const NO_SPOILERS: ReadonlySet<number> = new Set()

/**
 * 지금 그리는 리뷰 글에서 펼쳐진 스포일러 묶음. 펼친 기록이 다른 리뷰 글의 것이면 아무것도 펼치지 않는다.
 * 그리는 순간에 정하므로, 같은 자리에서 다른 리뷰로 바뀌어도 첫 화면부터 닫혀 있다(ISSUE-058).
 */
export function openSpoilersFor(revealed: Revealed, text: string): ReadonlySet<number> {
  return revealed.text === text ? revealed.ids : NO_SPOILERS
}

/** 마크업을 뺀 글자만(화면에 보이는 글자). 근거 구절 위치는 이 글자가 아니라 원문 기준이다(Segment.sourceStart로 옮긴다) */
export function toPlainText(segments: Segment[]): string {
  return segments.map((segment) => segment.text).join('')
}
