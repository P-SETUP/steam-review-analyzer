// 감성분석 기준 v0.8의 속성 15개. 이름은 백엔드 backend/constants.py와 같다. `other`는 넣지 않는다.
// 아이콘은 프로토타입의 아이콘 묶음에서 고른 FE 표시용 값이다.

import type { IconName } from '../components/Icon'

export const ASPECTS = {
  control_combat: { name: '조작·전투', icon: 'gamepad' },
  rules: { name: '규칙·전략', icon: 'layers' },
  difficulty: { name: '난이도', icon: 'chart' },
  balance: { name: '밸런스·운', icon: 'sliders' },
  content: { name: '콘텐츠', icon: 'layers' },
  progression: { name: '성장·진행 속도', icon: 'chart' },
  world: { name: '맵·월드', icon: 'home' },
  story: { name: '스토리·세계관·캐릭터', icon: 'book' },
  art: { name: '그래픽·아트', icon: 'palette' },
  sound: { name: '사운드·분위기', icon: 'headphones' },
  tech: { name: '최적화·버그·서버', icon: 'cpu' },
  ui: { name: 'UI·편의·안내', icon: 'layout' },
  multiplayer: { name: '멀티플레이·유저 환경', icon: 'message' },
  ops: { name: '업데이트·운영', icon: 'refresh' },
  price: { name: '가격·과금', icon: 'wallet' },
} as const satisfies Record<string, { name: string; icon: IconName }>

export type AspectId = keyof typeof ASPECTS

export function isAspectId(value: unknown): value is AspectId {
  return typeof value === 'string' && Object.hasOwn(ASPECTS, value)
}

/** v0.8의 범주 4개와 속한 속성. 순서는 backend/constants.py와 같다. */
export const ASPECT_GROUPS: { name: string; ids: AspectId[] }[] = [
  { name: '플레이', ids: ['control_combat', 'rules', 'difficulty', 'balance', 'content', 'progression', 'world'] },
  { name: '표현', ids: ['story', 'art', 'sound'] },
  { name: '기술', ids: ['tech'] },
  { name: '이용 환경', ids: ['ui', 'multiplayer', 'ops', 'price'] },
]
