import { describe, expect, it } from 'vitest'
import type { AnalysisAspect, AspectTags } from '../api/types'
import type { AspectId } from '../constants/aspects'
import { buildFitSummary, type Piece } from './fitSummary'

// 게임 요약 '내 기준으로 본 평가' 문단(FE 담당자 결정 2026-12-13, FE 표시 기준. 팀 합의가 아니다).
// 구조는 v3 472행: 맨 위 두 줄 → 선호 문단 → 걱정 문단 → 선택 기준 줄. 판정은 설계서 4-8절 (사) 그대로.
// 건수와 태그는 FE가 지어낸 시험용 값이다.

function aspect(id: AspectId, positive: number, neutral: number, negative: number, tags: AspectTags | null = null, info = 0): AnalysisAspect {
  return {
    aspect_id: id,
    playtime_median_minutes: null,
    overall: { positive_count: positive, neutral_count: neutral, negative_count: negative, evaluated_count: positive + neutral + negative, info_count: info },
    bins: [],
    summary: null,
    tags,
  }
}

const prefs = { positive: ['story', 'control_combat'] as [AspectId, AspectId], negative: ['difficulty', 'rules'] as [AspectId, AspectId] }
const text = (pieces: Piece[]) => pieces.map((piece) => piece.text).join('')
const kinds = (pieces: Piece[], kind: Piece['kind']) => pieces.filter((piece) => piece.kind === kind).map((piece) => piece.text)

/** 네 요소의 건수만 주고 문단을 만든다 */
function build(story: AnalysisAspect, combat: AnalysisAspect, difficulty = aspect('difficulty', 20, 5, 15), rules = aspect('rules', 10, 0, 10)) {
  return buildFitSummary(prefs, [story, combat, difficulty, rules])
}

describe('A. 맨 위 두 줄(선호 1·2순위, 판정마다 한 문장)', () => {
  const lead = (positive: number, neutral: number, negative: number) => text(build(aspect('story', positive, neutral, negative), aspect('control_combat', 45, 3, 65)).lead[0])

  it('다섯 판정과 0·9·10건', () => {
    expect(lead(55, 3, 4)).toBe('스토리·세계관·캐릭터를 중요하게 본다면 기대해도 좋아요.')
    expect(lead(20, 70, 10)).toBe('스토리·세계관·캐릭터를 중요하게 본다면 좋다는 평가가 더 많아요.')
    expect(lead(5, 0, 5)).toBe('스토리·세계관·캐릭터는 평가가 갈려요. 구매 전에 확인해보세요.')
    expect(lead(1, 7, 2)).toBe('스토리·세계관·캐릭터는 아쉽다는 평가가 더 많아요. 구매 전에 확인해보세요.')
    expect(lead(9, 0, 0)).toBe('스토리·세계관·캐릭터는 아직 리뷰가 적어요.')
    expect(lead(0, 0, 0)).toBe('스토리·세계관·캐릭터는 아직 평가가 없어요.')
    expect(lead(10, 0, 0)).toBe('스토리·세계관·캐릭터를 중요하게 본다면 기대해도 좋아요.')
  })

  it('두 줄이고, 요소 이름은 아이콘을 붙일 수 있게 따로 나온다. 조사는 받침에 맞춘다', () => {
    const summary = buildFitSummary({ positive: ['rules', 'price'], negative: ['difficulty', 'story'] }, [aspect('rules', 30, 0, 0), aspect('price', 0, 0, 30)])
    expect(summary.lead).toHaveLength(2)
    expect(text(summary.lead[0])).toBe('규칙·전략을 중요하게 본다면 기대해도 좋아요.')
    expect(text(summary.lead[1])).toBe('가격·과금은 아쉽다는 평가가 더 많아요. 구매 전에 확인해보세요.')
    expect(summary.lead[0][0]).toEqual({ kind: 'aspect', id: 'rules', text: '규칙·전략' })
  })
})

describe('B. 선호 문단', () => {
  it('1순위: n건 중 k건이 긍정적(또는 부정적)이에요. 숫자와 긍·부정은 강조 조각으로 나온다', () => {
    const want = build(aspect('story', 55, 3, 4), aspect('control_combat', 45, 3, 65)).want
    expect(text(want)).toBe('1순위로 고른 스토리·세계관·캐릭터는 62건 중 55건이 긍정적이에요. 반면 2순위인 조작·전투는 113건 중 65건이 부정적이에요.')
    expect(want.filter((piece) => piece.kind === 'num')).toEqual([
      { kind: 'num', tone: 'pos', text: '55건' },
      { kind: 'num', tone: 'pos', text: '긍정적' },
      { kind: 'num', tone: 'neg', text: '65건' },
      { kind: 'num', tone: 'neg', text: '부정적' },
    ])
    expect(kinds(want, 'aspect')).toEqual(['스토리·세계관·캐릭터', '조작·전투'])
  })

  it("2순위: 보여 주는 쪽이 1순위와 같으면 '2순위인 X도', 다르면 '반면 2순위인 X는'", () => {
    expect(text(build(aspect('story', 55, 3, 4), aspect('control_combat', 60, 0, 40)).want)).toContain(' 2순위인 조작·전투도 100건 중 60건이 긍정적이에요.')
    expect(text(build(aspect('story', 4, 3, 55), aspect('control_combat', 40, 0, 60)).want)).toContain(' 2순위인 조작·전투도 100건 중 60건이 부정적이에요.')
    expect(text(build(aspect('story', 4, 3, 55), aspect('control_combat', 60, 0, 40)).want)).toContain(' 반면 2순위인 조작·전투는 100건 중 60건이 긍정적이에요.')
  })

  // FE 담당자 결정 2026-12-13(107번): 동점은 양쪽을 함께 적는다. 이전 기대값: "50건 중 20건이 긍정적이에요. 2순위인 조작·전투도 …"(같으면 긍정 쪽)
  it('긍정과 부정이 같으면 양쪽을 함께 적는다. 다음 문장에는 "반면"도 "도"도 붙이지 않는다', () => {
    expect(text(build(aspect('story', 20, 10, 20), aspect('control_combat', 60, 0, 40)).want)).toBe(
      '1순위로 고른 스토리·세계관·캐릭터는 평가 50건 중 긍정과 부정이 각각 20건이에요. 2순위인 조작·전투는 100건 중 60건이 긍정적이에요.',
    )
    expect(text(build(aspect('story', 55, 3, 4), aspect('control_combat', 3, 4, 3)).want)).toBe(
      '1순위로 고른 스토리·세계관·캐릭터는 62건 중 55건이 긍정적이에요. 2순위인 조작·전투는 평가 10건 중 긍정과 부정이 각각 3건이에요.',
    )
  })

  it('긍정과 부정이 둘 다 0건이면 "모두 보통이에요"', () => {
    const summary = build(aspect('story', 0, 10, 0), aspect('control_combat', 60, 0, 40))
    expect(text(summary.want)).toBe('1순위로 고른 스토리·세계관·캐릭터는 평가 10건 모두 보통이에요. 2순위인 조작·전투는 100건 중 60건이 긍정적이에요.')
    // 맨 위 줄도 "평가가 갈려요"라고 하지 않는다(판정 기준은 그대로이고 이 경우의 문구만 다르다)
    expect(text(summary.lead[0])).toBe('스토리·세계관·캐릭터는 평가가 모두 보통이에요.')
    expect(text(summary.want)).not.toContain('중 0건')
  })

  it('동점에는 부정 태그를 붙이지 않는다', () => {
    const tie = aspect('control_combat', 20, 10, 20, { positive: ['#손맛'], negative: ['#구르기판정'] })
    const want = build(aspect('story', 55, 3, 4), tie).want
    expect(kinds(want, 'tag')).toEqual([])
    expect(text(want)).not.toContain('#')
  })

  it('동점이어도 0건이 아니면 맨 위 줄은 "평가가 갈려요" 그대로다(양쪽이 같다는 말과 어긋나지 않는다)', () => {
    expect(text(build(aspect('story', 20, 10, 20), aspect('control_combat', 60, 0, 40)).lead[0])).toBe('스토리·세계관·캐릭터는 평가가 갈려요. 구매 전에 확인해보세요.')
  })

  it('동점 문장은 9건 이하에는 쓰지 않는다', () => {
    expect(text(build(aspect('story', 3, 3, 3), aspect('control_combat', 0, 0, 0)).want)).toContain('아직 리뷰가 적어요(9건).')
  })

  it('1~9건과 0건은 건수 문장 대신 안내', () => {
    expect(text(build(aspect('story', 5, 0, 4), aspect('control_combat', 0, 0, 0)).want)).toBe(
      '1순위로 고른 스토리·세계관·캐릭터는 아직 리뷰가 적어요(9건). 2순위로 고른 조작·전투는 아직 평가가 없어요.',
    )
    // 1순위에 보여 줄 쪽이 없으면 2순위는 '반면'도 '도'도 붙이지 않는다
    expect(text(build(aspect('story', 5, 0, 4), aspect('control_combat', 60, 0, 40)).want)).toBe(
      '1순위로 고른 스토리·세계관·캐릭터는 아직 리뷰가 적어요(9건). 2순위인 조작·전투는 100건 중 60건이 긍정적이에요.',
    )
  })

  it('건수는 천 단위 쉼표를 넣는다', () => {
    expect(text(build(aspect('story', 1200, 100, 34), aspect('control_combat', 0, 0, 0)).want)).toContain('1,334건 중 1,200건이 긍정적이에요.')
  })
})

describe('B. 태그 구절(부정 쪽을 보여 줄 때만, 평가 10건 이상이고 서버가 태그를 줬을 때만)', () => {
  const tags = (negative: string[], positive: string[] = ['#손맛']): AspectTags => ({ positive, negative })
  const second = (combat: AnalysisAspect) => build(aspect('story', 55, 3, 4), combat).want

  it('부정 태그 2개: "이에요." 대신 태그 구절로 끝난다', () => {
    const want = second(aspect('control_combat', 45, 3, 65, tags(['#구르기판정', '#공격패턴'])))
    expect(text(want)).toContain('반면 2순위인 조작·전투는 113건 중 65건이 부정적이어서, #구르기판정 #공격패턴 관련 리뷰를 읽어보는 게 좋아요.')
    expect(kinds(want, 'tag')).toEqual(['#구르기판정', '#공격패턴'])
  })

  it('부정 태그 1개', () => {
    expect(text(second(aspect('control_combat', 45, 3, 65, tags(['#구르기판정']))))).toContain('부정적이어서, #구르기판정 관련 리뷰를 읽어보는 게 좋아요.')
  })

  it('부정 태그가 3개 이상이어도 앞의 2개만 쓴다', () => {
    expect(kinds(second(aspect('control_combat', 45, 3, 65, tags(['#a', '#b', '#c']))), 'tag')).toEqual(['#a', '#b'])
  })

  it('tags가 null이거나 negative가 비어 있으면 태그 구절 없이 "이에요."', () => {
    expect(text(second(aspect('control_combat', 45, 3, 65, null)))).toContain('113건 중 65건이 부정적이에요.')
    expect(text(second(aspect('control_combat', 45, 3, 65, tags([]))))).toContain('113건 중 65건이 부정적이에요.')
    // 평가 30건인데 서버가 tags를 주지 않은 경우
    expect(text(second(aspect('control_combat', 10, 0, 20, null)))).toContain('30건 중 20건이 부정적이에요.')
  })

  it('보여 주는 쪽이 긍정이면 태그가 있어도 넣지 않는다', () => {
    const want = build(aspect('story', 55, 3, 4, tags(['#느린전개'], ['#세계관'])), aspect('control_combat', 60, 0, 40, tags(['#구르기판정']))).want
    expect(kinds(want, 'tag')).toEqual([])
    expect(text(want)).not.toContain('#')
  })

  it('태그 최소 건수(평가 10건)의 경계: 10건이면 보이고, 판정을 하지 않는 9건은 태그가 와도 보이지 않는다', () => {
    expect(text(second(aspect('control_combat', 2, 1, 7, tags(['#구르기판정']))))).toContain('10건 중 7건이 부정적이어서, #구르기판정 관련 리뷰를 읽어보는 게 좋아요.')
    const nine = second(aspect('control_combat', 1, 1, 7, tags(['#구르기판정'])))
    expect(kinds(nine, 'tag')).toEqual([])
    expect(text(nine)).toContain('2순위로 고른 조작·전투는 아직 리뷰가 적어요(9건).')
  })

  it('10건은 요소 전체 평가 건수다. 부정 건수가 아니고, 기타도 넣지 않는다', () => {
    // 평가 12건, 부정 7건(10건 미만)이어도 태그가 보인다
    expect(kinds(second(aspect('control_combat', 4, 1, 7, tags(['#구르기판정']))), 'tag')).toEqual(['#구르기판정'])
    // 평가 9건 + 기타 20건: 평가 건수는 9건이라 보이지 않는다
    expect(kinds(second(aspect('control_combat', 1, 1, 7, tags(['#구르기판정']), 20)), 'tag')).toEqual([])
  })

  it('서버 기준이 몇 건이든 그대로 동작한다: 10~29건에 태그가 오면 보인다(지금 명세는 30건 미만 null)', () => {
    expect(kinds(second(aspect('control_combat', 5, 4, 20, tags(['#구르기판정']))), 'tag')).toEqual(['#구르기판정']) // 29건
  })

  it('태그 글자는 서버 값 그대로다(# 포함, 띄어쓰기와 글자를 고치지 않는다)', () => {
    const raw = ['# 구르기 판정', '<b>공격</b>패턴']
    expect(kinds(second(aspect('control_combat', 45, 3, 65, tags(raw))), 'tag')).toEqual(raw)
  })
})

describe('C. 걱정 문단', () => {
  const worry = (difficulty: AnalysisAspect, rules: AnalysisAspect) => text(build(aspect('story', 55, 3, 4), aspect('control_combat', 45, 3, 65), difficulty, rules).worry)
  const tail = ' 아래에서 각 요소의 근거를 확인할 수 있어요.'

  it('30건 이상은 "부정 p%"', () => {
    expect(worry(aspect('difficulty', 67, 3, 45), aspect('rules', 15, 0, 15))).toBe(`걱정 요소로 고른 난이도는 부정 39%, 규칙·전략은 부정 50%예요.${tail}`)
  })

  it('10~29건은 "n건 중 부정 k건"(명세 v0.3 68행). 끝맺음은 "이에요"', () => {
    expect(worry(aspect('difficulty', 67, 3, 45), aspect('rules', 13, 0, 13))).toBe(`걱정 요소로 고른 난이도는 부정 39%, 규칙·전략은 26건 중 부정 13건이에요.${tail}`)
    expect(worry(aspect('difficulty', 5, 0, 5), aspect('rules', 20, 0, 9))).toBe(`걱정 요소로 고른 난이도는 10건 중 부정 5건, 규칙·전략은 29건 중 부정 9건이에요.${tail}`)
  })

  it('경계: 29건은 건수, 30건은 퍼센트', () => {
    expect(worry(aspect('difficulty', 20, 0, 9), aspect('rules', 20, 0, 10))).toBe(`걱정 요소로 고른 난이도는 29건 중 부정 9건, 규칙·전략은 부정 33%예요.${tail}`)
  })

  it('0건은 "평가 없음"', () => {
    expect(worry(aspect('difficulty', 0, 0, 0), aspect('rules', 15, 0, 15))).toBe(`걱정 요소로 고른 난이도는 평가 없음, 규칙·전략은 부정 50%예요.${tail}`)
    expect(worry(aspect('difficulty', 67, 3, 45), aspect('rules', 0, 0, 0))).toBe(`걱정 요소로 고른 난이도는 부정 39%, 규칙·전략은 평가 없음이에요.${tail}`)
  })

  it('1~9건("아직 리뷰가 적어요")이 끼면 문장을 둘로 나눈다', () => {
    expect(worry(aspect('difficulty', 5, 0, 4), aspect('rules', 15, 0, 15))).toBe(`걱정 요소로 고른 난이도는 아직 리뷰가 적어요. 규칙·전략은 부정 50%예요.${tail}`)
    expect(worry(aspect('difficulty', 67, 3, 45), aspect('rules', 1, 0, 0))).toBe(`걱정 요소로 고른 난이도는 부정 39%예요. 규칙·전략은 아직 리뷰가 적어요.${tail}`)
  })

  it('근거가 하나도 없으면(둘 다 0건) 근거 안내 문장을 붙이지 않는다', () => {
    expect(worry(aspect('difficulty', 0, 0, 0), aspect('rules', 0, 0, 0))).toBe('걱정 요소로 고른 난이도는 평가 없음, 규칙·전략은 평가 없음이에요.')
  })

  it('부정 값은 강조 조각으로 나온다', () => {
    const pieces = build(aspect('story', 55, 3, 4), aspect('control_combat', 45, 3, 65), aspect('difficulty', 67, 3, 45), aspect('rules', 13, 0, 13)).worry
    expect(pieces.filter((piece) => piece.kind === 'num')).toEqual([
      { kind: 'num', tone: 'neg', text: '부정 39%' },
      { kind: 'num', tone: 'neg', text: '부정 13건' },
    ])
  })
})

describe('D. 선택 기준 줄과 그 밖의 경우', () => {
  it('선택 기준 · 선호 1 / 선호 2 · 걱정 1 / 걱정 2', () => {
    expect(build(aspect('story', 55, 3, 4), aspect('control_combat', 45, 3, 65)).basis).toBe('선택 기준 · 스토리·세계관·캐릭터 / 조작·전투 · 난이도 / 규칙·전략')
  })

  it('건수가 맞지 않거나 응답에 없는 요소는 값을 지어내지 않고 "평가 정보를 표시할 수 없어요"라고 적는다', () => {
    const broken = aspect('story', 55, 3, 4)
    broken.overall.evaluated_count = 70
    const summary = buildFitSummary(prefs, [broken, aspect('difficulty', 67, 3, 45)]) // control_combat, rules는 응답에 없음
    expect(text(summary.lead[0])).toBe('스토리·세계관·캐릭터는 현재 평가 정보를 표시할 수 없어요.')
    expect(text(summary.lead[1])).toBe('조작·전투는 현재 평가 정보를 표시할 수 없어요.')
    expect(text(summary.want)).toBe('1순위로 고른 스토리·세계관·캐릭터는 현재 평가 정보를 표시할 수 없어요. 2순위로 고른 조작·전투는 현재 평가 정보를 표시할 수 없어요.')
    expect(text(summary.worry)).toBe('걱정 요소로 고른 난이도는 부정 39%예요. 규칙·전략은 현재 평가 정보를 표시할 수 없어요. 아래에서 각 요소의 근거를 확인할 수 있어요.')
  })
})
