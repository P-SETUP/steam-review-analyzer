/**
 * 주소의 게임 번호를 숫자로 바꾼다. 양의 정수가 아니거나, 숫자로 바꾸면 값이 달라질 만큼 크면 null이다.
 * null이면 API를 부르지 않고 '없는 게임'으로 다룬다.
 */
export function parseAppId(value: string | undefined): number | null {
  // 지수 표기(1e3), 부호, 소수점, 공백, 앞자리 0은 받지 않는다
  if (!value || !/^[1-9]\d*$/.test(value)) return null
  const id = Number(value)
  return Number.isSafeInteger(id) ? id : null
}
