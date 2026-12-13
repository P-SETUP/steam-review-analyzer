import { describe, expect, it } from 'vitest'
import type { RecommendationItem } from '../api/types'
import { rankOf } from './recommendList'

// 게임 요약 위쪽의 '추천 N위 · 추천 점수 N점': 추천 목록 응답(명세 3-1절)에서 이 게임의 값을 그대로 꺼낸다.
function game(app_id: number, rank: number | null, score: number | null): RecommendationItem {
  return { app_id, analysis_status: 'ready', last_published_at: null, name_ko: `게임${app_id}`, name_en: `Game ${app_id}`, image_url: '', price: { is_free: true, amount: 0, currency: 'KRW' }, genres: [], play_modes: [], rank, score, aspects: [] }
}

describe('추천 응답에서 한 게임의 순위·점수 찾기', () => {
  const items = [game(9999005, 1, 72.3), game(1627720, 2, 69), game(730, null, null)]

  it('app_id가 같은 게임의 서버 순위·점수를 그대로 돌려준다(다시 계산하지 않는다)', () => {
    expect(rankOf(items, 1627720)).toEqual({ rank: 2, score: 69 })
    expect(rankOf(items, 9999005)).toEqual({ rank: 1, score: 72.3 })
  })

  it('목록에 있지만 순위가 없으면 순위·점수 null(화면은 "순위 없음")', () => {
    expect(rankOf(items, 730)).toEqual({ rank: null, score: null })
  })

  it('목록에 없는 게임이면 null(표시하지 않는다)', () => {
    expect(rankOf(items, 42)).toBeNull()
    expect(rankOf([], 1627720)).toBeNull()
  })
})
