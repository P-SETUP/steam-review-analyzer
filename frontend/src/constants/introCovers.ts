/**
 * 첫 방문 소개 화면에 예시로 보이는 게임 표지(세로).
 *
 * - 2026-12-14 서현 결정: 참고 캡처처럼 오른쪽에 세로 표지를 세 줄로 엇갈려 쌓는다. 15장(줄마다 5장).
 *   분석한 41개 게임 중 Steam 세로 그림이 있는 35개에서 골랐다. 세로 그림이 없는 여섯 게임
 *   (BIOHAZARD requiem, IRON NEST, Phantom Blade Zero, 하늘의 궤적 the 2nd, Dressmaker, Football Manager 27)은 뺐다.
 * - 이전(2026-12-13): 가로 대표 이미지 세 장(P의 거짓을 크게, 아래에 사이버펑크 2077과 카운터 스트라이크 2).
 *   이 세 장은 가장 잘 보이는 자리(가운데 줄 첫째·셋째, 오른쪽 줄 둘째)에 남겼다.
 * - 주소는 Steam 세로 표지(library_600x900.jpg)다. 서버 `image_url`(가로 header.jpg)과 다른 주소라 FE가 고정한 예시 그림이다.
 * - 화면에 고정해 둔 이유: 처음 온 사람에게는 선호도가 없어 추천 API를 부르지 않고, 게임 목록 API도 없다(2026-12-14 `GET /api/games` 404).
 *   표지 때문에 임의의 선호도를 만들거나 서버를 부르지 않는다. 서버에 게임이 늘거나 빠지면 이 파일을 손으로 고친다.
 * - 이름은 2026-12-14 팀 Mock의 `GET /api/games/{app_id}` name_ko·name_en 그대로다.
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

const portrait = (appId: number, name: string, nameEn: string): IntroCover => ({
  appId,
  name,
  nameEn,
  src: `https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/library_600x900.jpg`,
})

/** 세 줄(왼쪽 · 가운데 · 오른쪽). 가운데 줄은 아래로, 양쪽 줄은 위로 반 칸쯤 엇갈린다(app.css .introcol) */
export const INTRO_COLUMNS: readonly (readonly IntroCover[])[] = [
  [
    portrait(105600, 'Terraria', 'Terraria'),
    portrait(1086940, "Baldur's Gate 3", "Baldur's Gate 3"),
    portrait(2668510, 'Red Dead Redemption', 'Red Dead Redemption'),
    portrait(367520, 'Hollow Knight', 'Hollow Knight'),
    portrait(2246340, 'Monster Hunter Wilds', 'Monster Hunter Wilds'),
  ],
  [
    portrait(1627720, 'P의 거짓', 'Lies of P'),
    portrait(1245620, 'ELDEN RING', 'ELDEN RING'),
    portrait(1091500, '사이버펑크 2077', 'Cyberpunk 2077'),
    portrait(814380, 'Sekiro™: Shadows Die Twice - GOTY Edition', 'Sekiro™: Shadows Die Twice - GOTY Edition'),
    portrait(578080, '배틀그라운드', 'PUBG: BATTLEGROUNDS'),
  ],
  [
    portrait(646570, 'Slay the Spire', 'Slay the Spire'),
    portrait(730, '카운터 스트라이크 2', 'Counter-Strike 2'),
    portrait(553850, 'HELLDIVERS™ 2', 'HELLDIVERS™ 2'),
    portrait(2379780, 'Balatro', 'Balatro'),
    portrait(268910, 'Cuphead', 'Cuphead'),
  ],
]

/** 줄 순서대로 펼친 15장 */
export const INTRO_COVERS: readonly IntroCover[] = INTRO_COLUMNS.flat()
