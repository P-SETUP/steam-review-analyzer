// 켜고 끌 수 있게 만들어 둔 기능. 기본값은 모두 '팀이 괜찮다고 한 화면'이다.

/**
 * 보통 근거 구절(요소별 평가). 화면 기준(v3)에는 있지만 팀 답을 기다리는 중이라 기본은 꺼짐이다
 * (설계서 '결정 갱신' 8번, 정해야할것_FE먼저 85번). 꺼져 있으면 보통 구절 요청(sentiment=neutral)을 보내지 않는다.
 * 리뷰 전체보기의 '보통' 거르기는 이 스위치와 관계없이 늘 있다.
 *
 * 켜는 법: 개발 서버나 빌드를 실행할 때 환경 변수 VITE_NEUTRAL_PHRASES=on 을 준다. 정확히 'on'일 때만 켜진다.
 * 팀이 넣기로 하면 이 함수가 늘 true를 돌려주게 고친다.
 */
export function neutralPhrasesOn(value: string | undefined): boolean {
  return value === 'on'
}

export const NEUTRAL_PHRASES_ON = neutralPhrasesOn(import.meta.env.VITE_NEUTRAL_PHRASES as string | undefined)
