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

export function formatPrice(price: { is_free: boolean; amount: number }): string {
  return price.is_free ? '무료 플레이' : `${price.amount.toLocaleString('ko-KR')}원`
}

const dateOnly = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' })

/** ISO 시각 → '2026.12.06' (KST) */
export function formatDate(iso: string): string {
  const date = toDate(iso)
  if (date === null) return UNKNOWN_TIME
  return dateOnly.format(date).replace(/\.\s*/g, '.').replace(/\.$/, '')
}
