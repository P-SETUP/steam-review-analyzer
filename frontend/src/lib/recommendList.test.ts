import { describe, expect, it } from 'vitest'
import type { RecommendationAspect, RecommendationItem } from '../api/types'
import type { AspectId } from '../constants/aspects'
import type { Preferences } from './preferences'
import { filterByName, keepMoreOpen, prefsKeyOf, sampleBasisLabel, splitByRank, unrankedReason } from './recommendList'

// 명세 3-1절 예시 응답을 바탕으로 FE가 채운 값이다(이름·건수는 시험용).
function aspect(aspect_id: AspectId, positive: number, neutral: number, negative: number): RecommendationAspect {
  return { aspect_id, positive_count: positive, neutral_count: neutral, negative_count: negative, evaluated_count: positive + neutral + negative }
}

function game(app_id: number, name_ko: string, name_en: string, rank: number | null, score: number | null, extra: Partial<RecommendationItem> = {}): RecommendationItem {
  return {
    app_id,
    analysis_status: 'ready',
    last_published_at: null,
    name_ko,
    name_en,
    image_url: '',
    price: { is_free: false, amount: 10000, currency: 'KRW' },
    genres: [],
    play_modes: [],
    rank,
    score,
    aspects: [aspect('story', 5, 1, 1), aspect('art', 3, 0, 1), aspect('tech', 1, 0, 2), aspect('price', 1, 1, 1)],
    ...extra,
  }
}

const items = [
  game(1627720, 'P의 거짓', 'Lies of P', 1, 71.4),
  game(578080, '배틀그라운드', 'PUBG: BATTLEGROUNDS', 2, 58.0),
  game(9999003, '[테스트] 패턴 확인용 액션 게임', 'Test Action', null, null, { aspects: [aspect('story', 0, 0, 0), aspect('art', 3, 0, 1), aspect('multiplayer', 0, 0, 0), aspect('price', 1, 1, 1)] }),
  game(9999002, '[테스트] 아직 분석하지 않은 게임', 'Not Analyzed', null, null, { analysis_status: 'not_analyzed', aspects: null }),
]

describe('이름 검색 (받은 목록 안에서 거른다, 명세 245행)', () => {
  it('검색어가 없거나 공백뿐이면 받은 목록 그대로다', () => {
    expect(filterByName(items, '').map((i) => i.app_id)).toEqual([1627720, 578080, 9999003, 9999002])
    expect(filterByName(items, '   ').map((i) => i.app_id)).toEqual([1627720, 578080, 9999003, 9999002])
  })

  it('한글 이름과 영문 이름을 대소문자 없이 찾고 받은 순서를 지킨다', () => {
    expect(filterByName(items, 'p의').map((i) => i.app_id)).toEqual([1627720])
    expect(filterByName(items, ' pubg ').map((i) => i.app_id)).toEqual([578080])
    expect(filterByName(items, '테스트').map((i) => i.app_id)).toEqual([9999003, 9999002])
  })

  it('검색해도 서버 순위와 점수를 다시 매기지 않는다', () => {
    const found = filterByName(items, '배틀')
    expect(found).toHaveLength(1)
    expect(found[0].rank).toBe(2)
    expect(found[0].score).toBe(58.0)
  })

  it('찾는 게임이 없으면 빈 목록이다', () => {
    expect(filterByName(items, '없는 게임')).toEqual([])
  })
})

describe('순위 있는 게임과 없는 게임 나누기', () => {
  it('묶음 안의 순서는 받은 그대로다(다시 정렬하지 않는다)', () => {
    // 일부러 서버 순서를 섞어도 FE는 순서를 바꾸지 않는다
    const shuffled = [items[1], items[3], items[0], items[2]]
    const { ranked, unranked } = splitByRank(shuffled)
    expect(ranked.map((i) => i.app_id)).toEqual([578080, 1627720])
    expect(unranked.map((i) => i.app_id)).toEqual([9999002, 9999003])
  })
})

describe('순위가 없는 이유', () => {
  it('분석 전 게임', () => {
    expect(unrankedReason(items[3])).toBe('아직 분석하지 않은 게임이에요')
  })

  it('평가 0건인 요소를 이름으로 적는다(고른 순서대로)', () => {
    expect(unrankedReason(items[2])).toBe('스토리·세계관·캐릭터, 멀티플레이·유저 환경 평가가 없어 점수를 내지 않았어요')
  })

  it('명세에 없는 경우는 이유를 지어내지 않는다', () => {
    expect(unrankedReason(game(1, '이름', 'name', null, null))).toBe('점수를 내지 않은 게임이에요')
  })

  it('모르는 요소 id는 화면에 적지 않는다(2단계 보완 H)', () => {
    const unknown = aspect('story', 0, 0, 0)
    const withUnknown = game(2, '이름', 'name', null, null, { aspects: [{ ...unknown, aspect_id: 'romance' as AspectId }, unknown] })
    expect(unrankedReason(withUnknown)).toBe('스토리·세계관·캐릭터 평가가 없어 점수를 내지 않았어요')
    expect(unrankedReason(withUnknown)).not.toContain('romance')
  })

  it('평가 없는 요소가 모두 모르는 id면 평가가 없다고 하지 않고 표시가 어렵다고 적는다(2단계 보완 H)', () => {
    const onlyUnknown = game(3, '이름', 'name', null, null, { aspects: [{ ...aspect('story', 0, 0, 0), aspect_id: 'romance' as AspectId }, aspect('art', 3, 0, 1)] })
    expect(unrankedReason(onlyUnknown)).toBe('평가 정보를 표시하기 어려운 게임이에요')
  })
})

describe('더 보기 펼침을 지킬지 (2단계 보완 A)', () => {
  const prefs: Preferences = { positive: ['story', 'art'], negative: ['tech', 'price'] }
  it('선호도 키는 선호·비선호 순서를 담는다', () => {
    expect(prefsKeyOf(prefs)).toBe('story,art|tech,price')
    expect(prefsKeyOf({ positive: ['art', 'story'], negative: ['tech', 'price'] })).not.toBe(prefsKeyOf(prefs))
  })

  it('펼칠 때의 선호도와 지금 선호도가 같으면 지킨다(뒤로 가기·새로고침)', () => {
    expect(keepMoreOpen('story,art|tech,price', 'story,art|tech,price')).toBe(true)
  })

  it('선호도가 바뀌었으면 접는다', () => {
    expect(keepMoreOpen('story,art|tech,price', 'story,art|tech,ops')).toBe(false)
  })

  it('펼칠 때의 기록이 없으면(새 탭에서 주소를 바로 연 경우) 지킨다', () => {
    expect(keepMoreOpen(undefined, 'story,art|tech,price')).toBe(true)
  })
})

// 명세 v0.3.2 3-1절(329줄): 추천 카드의 표본 근거 문구는 FE가 aspects[].evaluated_count와 10건 기준으로 정한다.
// 문구는 서현이 팀에 낸 제안 그대로다(2026-12-14). 10건은 비율을 보이는 기준(MIN_EVALUATED)과 같다
describe('추천 카드의 표본 근거 문구 (명세 v0.3.2 3-1절)', () => {
  const four = (a: number, b: number, c: number, d: number) => [aspect('story', a, 0, 0), aspect('art', b, 0, 0), aspect('tech', 0, 0, c), aspect('price', 0, 0, d)]

  it('네 요소가 모두 평가 10건 이상이면 근거 확보', () => {
    expect(sampleBasisLabel(four(10, 10, 10, 10))).toBe('4개 요소 평가 근거 확보')
    expect(sampleBasisLabel(four(600, 45, 12, 10))).toBe('4개 요소 평가 근거 확보')
  })

  it('한 요소라도 9건 이하이면 일부 부족(경계: 9건은 부족, 10건은 충분)', () => {
    expect(sampleBasisLabel(four(9, 10, 10, 10))).toBe('일부 요소 표본 부족')
    expect(sampleBasisLabel(four(10, 10, 10, 1))).toBe('일부 요소 표본 부족')
    expect(sampleBasisLabel(four(1, 2, 30, 40))).toBe('일부 요소 표본 부족')
    expect(sampleBasisLabel(four(1, 2, 3, 10))).toBe('일부 요소 표본 부족')
  })

  it('네 요소가 모두 9건 이하이면 전체 부족', () => {
    expect(sampleBasisLabel(four(9, 9, 9, 9))).toBe('전체 요소 표본 부족')
    expect(sampleBasisLabel(four(1, 1, 1, 1))).toBe('전체 요소 표본 부족')
  })

  it('보통 평가도 건수에 들어간다(평가 건수 = 긍정 + 보통 + 부정)', () => {
    const mixed = [aspect('story', 3, 4, 3), aspect('art', 5, 5, 0), aspect('tech', 0, 9, 1), aspect('price', 2, 6, 2)]
    expect(sampleBasisLabel(mixed)).toBe('4개 요소 평가 근거 확보')
  })

  it('요소가 없거나 4개가 아니면 문구를 만들지 않는다(지어내지 않는다)', () => {
    expect(sampleBasisLabel(null)).toBeNull()
    expect(sampleBasisLabel([])).toBeNull()
    expect(sampleBasisLabel(four(10, 10, 10, 10).slice(0, 3))).toBeNull()
  })
})
