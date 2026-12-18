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

/** 목록에 없는 [태그]는 Steam 마크업이 아닐 수 있으므로 지우지 않고 글자 그대로 둔다. */
export function parseSteamMarkup(source: string): Segment[] {
  const segments: Segment[] = []
  const stack: string[] = []
  let spoilerCount = 0
  let currentSpoiler: number | null = null

  const push = (text: string) => {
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
    push(source.slice(cursor, match.index))
    cursor = match.index + raw.length

    if (name === 'noparse' && !closing) {
      const end = source.toLowerCase().indexOf('[/noparse]', cursor)
      push(source.slice(cursor, end === -1 ? source.length : end))
      cursor = end === -1 ? source.length : end + '[/noparse]'.length
      TAG.lastIndex = cursor
    } else if (name === 'noparse') {
      // 짝 없는 닫는 태그는 버린다
    } else if (name === '*') {
      if (closing) push(raw)
      else push(endsWithNewline() ? '• ' : '\n• ')
    } else if (name === 'hr') {
      if (!endsWithNewline()) push('\n')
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
      push(raw)
    }
  }
  push(source.slice(cursor))
  return segments
}

/** 마크업을 뺀 글자만. 근거 구절 위치는 이 글자 기준으로 센다. */
export function toPlainText(segments: Segment[]): string {
  return segments.map((segment) => segment.text).join('')
}
