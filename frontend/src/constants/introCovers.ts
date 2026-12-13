/**
 * 첫 방문 소개 화면에 예시로 보이는 게임 표지 세 장(2026-12-13 FE 담당자 결정: P의 거짓을 크게, 아래에 사이버펑크 2077과 카운터 스트라이크 2).
 *
 * - 주소는 서버가 게임마다 주는 `image_url`과 같은 Steam 대표 이미지(460×215)다(2026-12-13 팀 Mock의 `GET /api/games/{app_id}`와 같음을 확인).
 * - 화면에 고정해 둔 이유: 처음 온 사람에게는 선호도가 없어 추천 API를 부르지 않는다. 표지 때문에 임의의 선호도를 만들거나 서버를 부르지 않는다.
 * - 분석 수치가 아니라 '이런 게임을 다룬다'는 예시 그림이다. 순위·점수와는 관계가 없다.
 */
export interface IntroCover {
  appId: number
  /** 그림 설명(alt)에 쓰는 한글 이름 */
  name: string
  /** 그림을 못 불러왔을 때 대신 보이는 영문 이름(다른 화면의 대표 이미지와 같은 방식) */
  nameEn: string
  src: string
}

const steamHeader = (appId: number) => `https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/header.jpg`

export const INTRO_COVERS: readonly IntroCover[] = [
  { appId: 1627720, name: 'P의 거짓', nameEn: 'Lies of P', src: steamHeader(1627720) },
  { appId: 1091500, name: '사이버펑크 2077', nameEn: 'Cyberpunk 2077', src: steamHeader(1091500) },
  { appId: 730, name: '카운터 스트라이크 2', nameEn: 'Counter-Strike 2', src: steamHeader(730) },
]
