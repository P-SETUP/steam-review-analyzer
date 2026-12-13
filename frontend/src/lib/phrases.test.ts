import { describe, expect, it } from 'vitest'
import type { Evidence } from '../api/types'
import { collectPhrases, defaultPhrasePick, phraseTextsOf } from './phrases'

// 근거 구절 모음("리뷰에서는 이렇게 말해요")의 표시 규칙(설계서 4-8절 (마), 명세 482행: 고르는 규칙은 FE).
// 리뷰 1건당 구절 1개, 5자 이상(임시 기준)이고 앞에서 안 나온 첫 구절. 순서는 받은 리뷰 순서(도움된 순) 그대로.
// 리뷰와 구절은 FE가 지어낸 시험용 값이다.

function at(text: string, phrase: string, from = 0): Evidence {
  const start = text.indexOf(phrase, from)
  if (start === -1) throw new Error(`시험 데이터 오류: '${phrase}'가 원문에 없음`)
  return { text: phrase, start, end: start + phrase.length }
}
const none = (text: string): Evidence => ({ text, start: null, end: null })
const review = (review_id: string, text: string, evidence: Evidence[]) => ({ review_id, text, evidence })
const texts = (items: ReturnType<typeof collectPhrases>) => items.map((item) => item.text)

describe('근거 구절 모음', () => {
  it('리뷰 1건당 첫 구절 하나만 고르고 받은 리뷰 순서를 지킨다', () => {
    const a = '보스전이 정말 재밌어요. 음악도 좋아요. 그래픽도 예뻐요.'
    const b = '타격감이 손에 착 붙어요.'
    const result = collectPhrases([review('1', a, [at(a, '보스전이 정말 재밌어요'), at(a, '음악도 좋아요'), at(a, '그래픽도 예뻐요')]), review('2', b, [at(b, '타격감이 손에 착 붙어요')])])
    expect(texts(result)).toEqual(['보스전이 정말 재밌어요', '타격감이 손에 착 붙어요'])
    expect(result.map((item) => item.reviewId)).toEqual(['1', '2'])
  })

  it('같은 구절은 한 번만 넣고, 그 리뷰는 다음 구절을 쓴다(중복 제거)', () => {
    const a = '보스가 재밌어요'
    const b = '보스가 재밌어요. 맵도 넓어요 정말로.'
    const c = '보스가 재밌어요'
    const result = collectPhrases([review('1', a, [at(a, '보스가 재밌어요')]), review('2', b, [at(b, '보스가 재밌어요'), at(b, '맵도 넓어요 정말로')]), review('3', c, [at(c, '보스가 재밌어요')])])
    expect(texts(result)).toEqual(['보스가 재밌어요', '맵도 넓어요 정말로'])
  })

  it('마크업과 공백만 다른 구절은 같은 구절로 본다', () => {
    const a = '[b]보스가[/b] 재밌어요'
    const b = '보스가\n  재밌어요'
    const result = collectPhrases([review('1', a, [at(a, '[b]보스가[/b] 재밌어요')]), review('2', b, [at(b, '보스가\n  재밌어요')])])
    expect(texts(result)).toEqual(['보스가 재밌어요'])
  })

  it('4자 구절은 건너뛰고 5자 구절은 넣는다(이모지는 한 글자로 센다)', () => {
    const a = '노잼이다 그러나 꿀잼이다'
    const result = collectPhrases([review('1', a, [at(a, '노잼이다'), at(a, '꿀잼이다')])])
    expect(result).toEqual([])
    const b = '최고예요👍 진짜'
    expect(texts(collectPhrases([review('2', b, [at(b, '최고예요👍')])]))).toEqual(['최고예요👍'])
    const c = '좋음👍👍 짱'
    expect(collectPhrases([review('3', c, [at(c, '좋음👍👍')])])).toEqual([])
  })

  it('글자 수는 사용자에게 보이는 한 글자로 센다(하트·피부색·가족 이모지도 한 글자). 서버 위치는 UTF-16 그대로다', () => {
    // 보이는 글자 4자: 코드 포인트로는 5·6·6이라 예전에는 들어갔다(ISSUE-060)
    for (const phrase of ['좋아요❤️', '최고👍🏽👍🏽', '굿굿굿👨‍👩‍👧']) {
      const text = `${phrase} 끝`
      expect(collectPhrases([review('1', text, [at(text, phrase)])])).toEqual([])
    }
    // 보이는 글자 5자면 넣는다. 위치(start·end)는 UTF-16 길이 그대로 쓴다
    const text = '앞 정말좋아❤️ 뒤'
    const result = collectPhrases([review('2', text, [at(text, '정말좋아❤️')])])
    expect(texts(result)).toEqual(['정말좋아❤️'])
    expect(result[0].evidence).toEqual({ text: '정말좋아❤️', start: 2, end: 8 })
    expect(text.slice(2, 8)).toBe('정말좋아❤️')
  })

  it('위치가 없거나 틀린 구절 자체에 [spoiler]가 들어 있으면 모음에 넣지 않는다(리뷰에 스포일러 표시가 없어도)', () => {
    const plain = '평범한 리뷰예요. 그래픽은 정말 예뻐요.'
    const result = collectPhrases([
      review('1', plain, [none('결말은 [spoiler]범인이 집사[/spoiler]'), { text: '결말은 [SPOILER]범인이 집사', start: 0, end: 3 }, { text: '범인이 집사[/spoiler] 그래서', start: 99, end: 120 }, at(plain, '그래픽은 정말 예뻐요')]),
    ])
    expect(texts(result)).toEqual(['그래픽은 정말 예뻐요'])
    expect(JSON.stringify(result)).not.toContain('범인이 집사')
  })

  it('위치가 null인 구절은 스포일러가 없는 리뷰에서만 넣는다', () => {
    const plain = '그래픽이 예뻐요'
    const spoiler = '좋아요 [spoiler]결말이 슬퍼요[/spoiler]'
    const result = collectPhrases([review('1', plain, [none('서버가 못 찾은 구절이에요')]), review('2', spoiler, [none('결말이 정말 슬퍼요')])])
    expect(texts(result)).toEqual(['서버가 못 찾은 구절이에요'])
    expect(result[0]).toMatchObject({ placed: false })
  })

  it('스포일러 안의 구절과 경계에 걸친 구절은 넣지 않고, 그 리뷰의 다음 구절을 쓴다', () => {
    const text = '초반은 정말 좋아요. [spoiler]마지막에 주인공이 배신해요[/spoiler] 그래도 추천해요 여러분.'
    const result = collectPhrases([
      review('1', text, [at(text, '주인공이 배신해요'), at(text, '좋아요. [spoiler]마지막에'), at(text, '그래도 추천해요 여러분')]),
    ])
    expect(texts(result)).toEqual(['그래도 추천해요 여러분'])
  })

  it('스포일러가 있는 리뷰라도 바깥에 있는 위치 있는 구절은 넣는다', () => {
    const text = '초반은 정말 좋아요. [spoiler]마지막에 배신해요[/spoiler]'
    expect(texts(collectPhrases([review('1', text, [at(text, '초반은 정말 좋아요')])]))).toEqual(['초반은 정말 좋아요'])
  })

  it('마크업을 가로지르는 구절은 화면에 보이는 글자로 적는다', () => {
    const text = "아쉬움은 전부 [b]'원래 이런 게임'[/b]이라며 넘기니까"
    const result = collectPhrases([review('1', text, [at(text, "전부 [b]'원래 이런 게임'[/b]이라며 넘기니까")])])
    expect(texts(result)).toEqual(["전부 '원래 이런 게임'이라며 넘기니까"])
    expect(result[0]).toMatchObject({ placed: true, evidence: { start: 5 } })
  })

  it('목록 항목이나 가로줄을 가로지르는 구절은 끼워 넣은 글자 자리에 띄어쓰기를 둔다(낱말이 붙지 않게)', () => {
    const list = '단점[list][*]튕김[*]프레임 저하[/list]'
    const hr = '그래픽 좋음[hr]소리 좋음'
    const result = collectPhrases([review('1', list, [at(list, '튕김[*]프레임 저하')]), review('2', hr, [at(hr, '좋음[hr]소리')])])
    expect(texts(result)).toEqual(['튕김 프레임 저하', '좋음 소리'])
  })

  it('위치가 틀린 구절은 칠할 수 없으므로 위치 없는 구절처럼 다룬다(스포일러 리뷰에서는 빼고)', () => {
    const plain = '보스전이 정말 재밌어요'
    const spoiler = '좋아요 [spoiler]결말이 슬퍼요[/spoiler]'
    const result = collectPhrases([
      review('1', plain, [{ text: '보스전이 정말 재밌어요', start: 3, end: 5 }]),
      review('2', spoiler, [{ text: '결말이 슬퍼요 진짜로', start: 0, end: 99 }]),
    ])
    expect(texts(result)).toEqual(['보스전이 정말 재밌어요'])
    expect(result[0]).toMatchObject({ placed: false })
  })

  it('근거 구절이 없거나 빈 구절뿐인 리뷰는 넣지 않는다', () => {
    expect(collectPhrases([review('1', '그냥 그래요', []), review('2', '그냥 그래요', [none('   ')])])).toEqual([])
  })
})

// ---------- 4단계에서 더한 것 ----------

describe('한 리뷰의 구절 전부(보통 근거 구절 줄에 함께 적는다, v3 796~800행)', () => {
  it('보여도 되는 구절을 받은 순서대로 모두 준다. 같은 구절은 한 번만', () => {
    const text = '보스전은 재밌어요. 그런데 맵이 헷갈려요. 보스전은 재밌어요.'
    const result = phraseTextsOf(review('1', text, [at(text, '보스전은 재밌어요'), at(text, '맵이 헷갈려요'), at(text, '보스전은 재밌어요', 20)]))
    expect(result).toEqual(['보스전은 재밌어요', '맵이 헷갈려요'])
  })

  it('스포일러 안이나 경계에 걸친 구절은 빼고, 스포일러 리뷰의 위치 없는 구절도 뺀다', () => {
    const text = '전투는 좋아요 [spoiler]마지막에 주인공이 죽어요[/spoiler] 음악도 좋아요'
    const result = phraseTextsOf(review('1', text, [at(text, '전투는 좋아요'), at(text, '주인공이 죽어요'), none('주인공이 죽어요'), at(text, '음악도 좋아요')]))
    expect(result).toEqual(['전투는 좋아요', '음악도 좋아요'])
    expect(result.join(' ')).not.toContain('죽어요')
  })

  it('구절 글자에 [spoiler]가 들어 있으면 위치가 없어도 적지 않는다', () => {
    expect(phraseTextsOf(review('1', '평범한 리뷰예요', [none('[spoiler]숨긴 말[/spoiler]'), none('평범한 구절')]))).toEqual(['평범한 구절'])
  })
})

describe('처음 고른 구절(v3 567행: 긍정 첫 구절, 없으면 부정 첫 구절)', () => {
  it('긍정 구절이 있으면 긍정 첫 구절', () => {
    expect(defaultPhrasePick(3, 2)).toEqual({ kind: 'positive', index: 0 })
  })
  it('긍정이 없으면 부정 첫 구절', () => {
    expect(defaultPhrasePick(0, 2)).toEqual({ kind: 'negative', index: 0 })
  })
  it('둘 다 없으면 고른 구절이 없다(보통 구절은 처음 고르는 대상이 아니다)', () => {
    expect(defaultPhrasePick(0, 0)).toBeNull()
  })
})
