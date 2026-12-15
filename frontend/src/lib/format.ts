import { ratePercent } from './rates'

const dateTime = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** 날짜로 읽을 수 없는 값(누락·형식 불량)일 때 대신 적는 말. 예외를 던지면 화면 전체가 비어 버린다(ISSUE-024) */
export const UNKNOWN_TIME = '시각 확인 불가'

function toDate(iso: unknown): Date | null {
  if (typeof iso !== 'string') return null
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? null : date
}

/** ISO 시각 → '2026.12.06 12:00' (KST). 프로토타입의 시각 표기와 같다. */
export function formatKst(iso: string): string {
  const date = toDate(iso)
  if (date === null) return UNKNOWN_TIME
  return dateTime
    .format(date)
    .replace(/\.\s*/g, '.')
    .replace(/\.(?=\d{2}:)/, ' ')
}

/**
 * 분 → '43분', '1시간', '1시간 59분', '2.5시간', '36시간'.
 * 2시간 미만은 반올림하지 않고 시간과 분으로 적는다. 119분이 '2시간'으로 보이면 입문 가이드의 '2시간 미만'과 어긋난다(ISSUE-025).
 */
export function formatPlaytime(minutes: number): string {
  if (minutes < 60) return `${minutes}분`
  if (minutes < 120) return minutes === 60 ? '1시간' : `1시간 ${minutes - 60}분`
  const hours = minutes / 60
  if (hours < 10) return `${Math.round(hours * 10) / 10}시간`
  return `${Math.round(hours).toLocaleString('ko-KR')}시간`
}

/** 가격. 상점에 가격이 없으면(price: null, 예: 판매가 끝난 EA SPORTS FC 25) "가격 정보 없음" */
export function formatPrice(price: { is_free: boolean; amount: number } | null): string {
  if (price === null) return '가격 정보 없음'
  return price.is_free ? '무료 플레이' : `${price.amount.toLocaleString('ko-KR')}원`
}

/** 건수 → '1,234건' */
export function formatCount(count: number): string {
  return `${count.toLocaleString('ko-KR')}건`
}

/**
 * 한쪽 비율을 적는 말(표기 층). 기준값은 모른다. 퍼센트를 보일 만한 건수인지는 부르는 쪽이 정해 방식으로 넘긴다.
 * - percent: '89%'  - count: '62건 중 55건'  - both: '89% · 55건'
 * 평가 0건이면 null(비율 없음, 0%가 아니다). 퍼센트는 그쪽만 따로 반올림한다. 세 감성의 합을 100에 맞추지 않는다.
 */
export type RateStyle = 'percent' | 'count' | 'both'

export function rateLabel(count: number, evaluatedCount: number, style: RateStyle = 'both'): string | null {
  const percent = ratePercent(count, evaluatedCount)
  if (percent === null) return null
  if (style === 'count') return `${evaluatedCount.toLocaleString('ko-KR')}건 중 ${count.toLocaleString('ko-KR')}건`
  if (style === 'percent') return `${percent}%`
  return `${percent}% · ${formatCount(count)}`
}

/**
 * 앞말의 마지막 글자에 맞는 조사(게임 요약의 문장, FE 담당자 결정 2026-12-13).
 * topic 은/는, object 을/를, copula 이에요/예요, also 도.
 * 한글은 받침으로, 숫자와 %는 읽는 소리(영·일·삼·육·칠·팔은 받침 있음, 퍼센트는 없음)로 고른다. 그 밖의 글자는 받침이 없는 것으로 본다.
 */
export type JosaKind = 'topic' | 'object' | 'copula' | 'also'

const JOSA: Record<JosaKind, [withFinal: string, withoutFinal: string]> = {
  topic: ['은', '는'],
  object: ['을', '를'],
  copula: ['이에요', '예요'],
  also: ['도', '도'],
}

export function josa(word: string, kind: JosaKind): string {
  return JOSA[kind][hasFinalConsonant(word) ? 0 : 1]
}

function hasFinalConsonant(word: string): boolean {
  const last = word.trim().slice(-1)
  if (last >= '가' && last <= '힣') return (last.charCodeAt(0) - 0xac00) % 28 !== 0
  return '013678'.includes(last) && last !== ''
}

/** 추천 점수. 서버 값(소수 첫째 자리, 명세 291행)을 그대로 적는다. 정수로 줄이지 않는다 */
export function formatScore(score: number): string {
  return score.toFixed(1)
}

const dateOnly = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' })

/** ISO 시각 → '2026.12.06' (KST) */
export function formatDate(iso: string): string {
  const date = toDate(iso)
  if (date === null) return UNKNOWN_TIME
  return dateOnly.format(date).replace(/\.\s*/g, '.').replace(/\.$/, '')
}
