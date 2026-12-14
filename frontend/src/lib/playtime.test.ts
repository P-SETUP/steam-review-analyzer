import { describe, expect, it, vi } from 'vitest'
import type { AnalysisAspect, AnalysisBin, AspectBinCounts, BinId } from '../api/types'
import { TENTATIVE } from '../constants/thresholds'
import { aspectBinsOf, basisText, binName, binRate, boundaryText, shareOf, shareStep, trendSentence, unbinnedCount } from './playtime'

// 7단계: 상세 분석의 계산(설계서 4-8절 (라), 명세 1-5·1-6·3-3절). 값은 FE가 지어낸 시험용 값이다.

const bin = (id: BinId, min: number, max: number | null, reviews = 200): AnalysisBin => ({ bin_id: id, min_minutes: min, max_minutes_exclusive: max, review_count: reviews })
const counts = (id: BinId, positive: number, neutral: number, negative: number, info = 0): AspectBinCounts => ({
  bin_id: id,
  positive_count: positive,
  neutral_count: neutral,
  negative_count: negative,
  evaluated_count: positive + neutral + negative,
  info_count: info,
})
const BIN_IDS: BinId[] = ['b1', 'b2', 'b3']

describe('구간 경계 표기(하한 포함, 상한 미포함. 반올림하지 않는다)', () => {
  it('60의 배수는 시간, 아니면 시간과 분, 1시간 미만은 분', () => {
    expect(boundaryText(1200)).toBe('20시간')
    expect(boundaryText(1571)).toBe('26시간 11분')
    expect(boundaryText(45)).toBe('45분')
    expect(boundaryText(120000)).toBe('2,000시간')
  })

  it('명세 예시 경계 1200·2640분', () => {
    expect(binName(bin('b1', 0, 1200))).toBe('20시간 미만')
    expect(binName(bin('b2', 1200, 2640))).toBe('20~44시간')
    expect(binName(bin('b3', 2640, null))).toBe('44시간 이상')
  })

  it('60의 배수가 아닌 경계는 분까지 적는다(26시간으로 줄이면 26시간~26시간 11분 리뷰가 어긋난다)', () => {
    expect(binName(bin('b1', 0, 1571))).toBe('26시간 11분 미만')
    expect(binName(bin('b2', 1571, 2948))).toBe('26시간 11분~49시간 8분')
    expect(binName(bin('b3', 2948, null))).toBe('49시간 8분 이상')
    expect(binName(bin('b2', 45, 90))).toBe('45분~1시간 30분')
  })

  it('리뷰가 없는 구간(두 경계가 같음)은 "리뷰 없음"', () => {
    expect(binName(bin('b2', 1200, 1200, 0))).toBe('리뷰 없음')
  })
})

describe('언급 비율 =구간의 요소 평가 건수 ÷ 구간 리뷰 수(명세 162행, 긍정률이 아님)', () => {
  it('기타(info)는 세지 않는다. 반올림', () => {
    expect(shareOf(counts('b1', 24, 0, 4, 1), bin('b1', 0, 1571, 200))).toBe(14)
  })
  it('구간 리뷰 0건이면 null("—"), 평가 0건이면 0%', () => {
    expect(shareOf(counts('b2', 0, 0, 0), bin('b2', 1200, 1200, 0))).toBeNull()
    expect(shareOf(counts('b1', 0, 0, 0, 3), bin('b1', 0, 1200, 200))).toBe(0)
  })
  it('색 단계는 10%p씩 다섯 단계(임시 기준)', () => {
    expect([0, 9, 10, 19, 20, 39, 40, 100].map(shareStep)).toEqual([0, 0, 1, 1, 2, 3, 4, 4])
    expect(TENTATIVE.shareStep).toBe(10)
  })
})

describe('구간별 긍정·부정 비율(평가 10건 이상일 때만, 명세 169행)', () => {
  it('9건이면 비율 없음, 10건이면 있음', () => {
    expect(binRate(counts('b1', 5, 1, 3))).toEqual({ evaluated: 9, positive: null, negative: null })
    expect(binRate(counts('b1', 6, 1, 3))).toEqual({ evaluated: 10, positive: 60, negative: 30 })
  })
})

// 상세 분석 보완 2(2026-12-13 FE 담당자): 그래프 위에는 한 문장만 적는다. 문장을 고르는 규칙과 10%p는 FE 임시안이다(팀 합의 아님).
// 이전 '변화 문장' 테스트(긍정·부정 한 줄씩, "(52% → 95% → 92%)", "구간마다 평가가 적어 참고만 하세요")는 요구사항이 바뀌어 이 묶음으로 바꿨다.
describe('그래프 위 한 문장(FE 임시안: 어떤 감성을 말할지 → 10%p 이상이면 다른 구간, 미만이면 범위)', () => {
  const say = (list: Parameters<typeof trendSentence>[0]) => trendSentence(list).text
  const three = (rows: [number, number, number][]) => rows.map(([positive, neutral, negative], index) => counts(BIN_IDS[index], positive, neutral, negative))
  /** 평가 100건인 세 구간: [긍정, 부정] 숫자가 곧 퍼센트 */
  const percent = (rows: [number, number][]) => three(rows.map(([positive, negative]) => [positive, 100 - positive - negative, negative]))

  describe('1) 어떤 감성을 말할지', () => {
    it('세 구간 모두에서 같은 감성이 단독으로 가장 많으면 그 감성(다른 쪽의 구간 차이가 더 커도)', () => {
      // 사이버펑크 2077 최적화·버그·서버: 부정 74→81→71%(폭 10), 긍정 19→12→26%(폭 14)
      expect(say(three([[8, 3, 32], [5, 3, 34], [9, 1, 25]]))).toBe('부정 비율은 플레이타임이 중간인 구간에서 81%였고, 나머지 두 구간에서는 71~74%였어요.')
    })
    it('단독 1위는 반올림한 비율이 아니라 실제 건수로 본다(161건과 160건은 둘 다 40%)', () => {
      expect(say(three([[161, 79, 160], [161, 79, 160], [161, 79, 160]]))).toBe('긍정 비율은 세 구간 모두 40%였어요.')
    })
    it('구간마다 1위가 다르면 긍정·부정 중 구간 차이가 더 큰 쪽', () => {
      // P의 거짓 조작·전투: 짧은 구간은 부정, 나머지는 긍정이 가장 많다. 긍정 42→57→67%(폭 25), 부정 57→29→21%(폭 36)
      expect(say(three([[22, 1, 30], [39, 9, 20], [39, 7, 12]]))).toBe('부정 비율은 플레이타임이 가장 짧은 구간에서 57%, 가장 긴 구간에서 21%로, 긴 구간일수록 낮았어요.')
    })
    it('공동 1위인 구간이 있어도 대표 감성을 정하지 않고 구간 차이가 더 큰 쪽', () => {
      // 테스트 게임 9999003 콘텐츠: 긴 구간이 긍정 24건 = 부정 24건. 긍정 70→72→40%(폭 32), 부정 13→12→40%(폭 28)
      expect(say(three([[42, 10, 8], [43, 10, 7], [24, 12, 24]]))).toBe('긍정 비율은 플레이타임이 가장 긴 구간에서 40%였고, 나머지 두 구간에서는 70~72%였어요.')
    })
    // 상세 분석 보완 3(2026-12-13 FE 담당자): 폭이 같고 10%p 이상인 경우(P의 거짓 그래픽·아트)는 두 범위 대신 아래 '1-2)' 묶음의 문장으로 바꿨다.
    // 이 테스트에 있던 그래픽·아트의 기대값("세 구간의 긍정 비율은 47~96%, 부정 비율은 4~53%였어요.")만 그쪽으로 옮겼다
    it('긍정·부정의 구간 차이도 같으면(10%p 미만) 두 범위를 적는다', () => {
      expect(say(three([[40, 20, 40], [40, 20, 40], [40, 20, 40]]))).toBe('세 구간의 긍정 비율은 40%, 부정 비율은 40%였어요.')
      // 긍정 45→48→45%, 부정 45→42→45%(둘 다 폭 3)
      expect(say(three([[45, 10, 45], [48, 10, 42], [45, 10, 45]]))).toBe('세 구간의 긍정 비율은 45~48%, 부정 비율은 42~45%였어요.')
    })
    it('세 구간 모두 보통이 단독 1위면 그 사실만(긍정·부정 차이가 10%p 이상이어도)', () => {
      expect(say(three([[30, 60, 10], [20, 60, 20], [10, 60, 30]]))).toBe('세 구간 모두 보통 평가가 가장 많았어요.')
    })
    it('보통이 일부 구간에서만 1위면 보통을 대표로 삼지 않는다', () => {
      // 긍정 30→20→50%(폭 30), 부정 10→20→20%(폭 10)
      expect(say(three([[30, 60, 10], [20, 60, 20], [50, 30, 20]]))).toBe('긍정 비율은 플레이타임이 중간인 구간에서 20%로 가장 낮았고, 가장 긴 구간에서 50%로 가장 높았어요.')
    })
  })

  describe('1-2) 1위가 구간마다 다르고 긍정·부정의 구간 차이가 같으며 10%p 이상이면: 걱정 요소는 부정, 그 밖에는 긍정을 세 구간 값으로(보완 3)', () => {
    // P의 거짓 그래픽·아트: 긍정 47→81→96%, 부정 53→15→4%(둘 다 폭 49). 짧은 구간은 부정, 나머지는 긍정이 가장 많다
    const art = three([[8, 0, 9], [21, 1, 4], [25, 0, 1]])
    it('걱정 요소로 고르지 않았으면 긍정 비율', () => {
      expect(trendSentence(art, { name: '그래픽·아트', worried: false })).toEqual({ text: '그래픽·아트를 긍정적으로 평가한 비율은 짧은 구간에서 47%, 중간 구간에서 81%, 긴 구간에서 96%였어요.', weak: false })
    })
    it('구매할 때 걱정하는 요소로 골랐으면 부정 비율', () => {
      expect(trendSentence(art, { name: '그래픽·아트', worried: true }).text).toBe('그래픽·아트를 부정적으로 평가한 비율은 짧은 구간에서 53%, 중간 구간에서 15%, 긴 구간에서 4%였어요.')
    })
    it('요소 이름의 받침에 맞춰 을·를을 고른다. 이름을 주지 않으면 "이 요소"', () => {
      expect(trendSentence(art, { name: '규칙·전략', worried: false }).text).toBe('규칙·전략을 긍정적으로 평가한 비율은 짧은 구간에서 47%, 중간 구간에서 81%, 긴 구간에서 96%였어요.')
      expect(say(art)).toBe('이 요소를 긍정적으로 평가한 비율은 짧은 구간에서 47%, 중간 구간에서 81%, 긴 구간에서 96%였어요.')
    })
    it('경계: 폭이 같고 정확히 10%p면 세 구간 값, 9%p면 두 범위 그대로', () => {
      // 짧은 구간은 부정, 중간·긴 구간은 긍정이 가장 많다
      expect(say(percent([[45, 50], [50, 45], [55, 40]]))).toBe('이 요소를 긍정적으로 평가한 비율은 짧은 구간에서 45%, 중간 구간에서 50%, 긴 구간에서 55%였어요.')
      expect(say(percent([[45, 50], [50, 45], [54, 41]]))).toBe('세 구간의 긍정 비율은 45~54%, 부정 비율은 41~50%였어요.')
    })
    it('다른 문장 유형은 걱정 요소 여부와 상관없이 그대로다', () => {
      const cases = [
        three([[11, 2, 8], [18, 0, 1], [12, 0, 1]]), // 단독 1위 긍정
        three([[8, 3, 32], [5, 3, 34], [9, 1, 25]]), // 단독 1위 부정
        three([[22, 1, 30], [39, 9, 20], [39, 7, 12]]), // 1위가 다르고 부정 폭이 큼
        three([[42, 10, 8], [43, 10, 7], [24, 12, 24]]), // 공동 1위, 긍정 폭이 큼
        three([[40, 20, 40], [40, 20, 40], [40, 20, 40]]), // 폭이 같고 10%p 미만
        three([[30, 60, 10], [20, 60, 20], [10, 60, 30]]), // 보통 단독 1위
        three([[4, 1, 3], [10, 1, 3], [10, 2, 4]]), // 한 구간만 10건 미만
        three([[0, 0, 0], [0, 0, 0], [0, 0, 0]]), // 모두 0건
      ]
      for (const list of cases) {
        expect(trendSentence(list, { name: '그래픽·아트', worried: true })).toEqual(trendSentence(list))
        expect(trendSentence(list, { name: '그래픽·아트', worried: false })).toEqual(trendSentence(list))
      }
    })
  })

  describe('2) 고른 감성의 구간 차이가 10%p 이상이면 어느 구간이 다른지', () => {
    it('한 구간만 다르고 나머지 두 구간이 5%p 안쪽이면 그 구간과 나머지의 범위', () => {
      // 사이버펑크 2077 조작·전투: 긍정 52→95→92%
      expect(say(three([[11, 2, 8], [18, 0, 1], [12, 0, 1]]))).toBe('긍정 비율은 플레이타임이 가장 짧은 구간에서 52%였고, 나머지 두 구간에서는 92~95%였어요.')
      expect(say(percent([[70, 13], [72, 12], [40, 30]]))).toBe('긍정 비율은 플레이타임이 가장 긴 구간에서 40%였고, 나머지 두 구간에서는 70~72%였어요.')
    })
    it('나머지 두 값이 같으면 한 번만 적는다', () => {
      // 테스트 게임 9999003 성장·진행 속도: 긍정 73→50→73%
      expect(say(three([[44, 8, 8], [30, 10, 20], [44, 8, 8]]))).toBe('긍정 비율은 플레이타임이 중간인 구간에서 50%였고, 나머지 두 구간에서는 73%였어요.')
    })
    it('계속 오르거나 내리면 가장 짧은·가장 긴 구간의 값과 방향', () => {
      expect(say(percent([[40, 20], [55, 20], [70, 20]]))).toBe('긍정 비율은 플레이타임이 가장 짧은 구간에서 40%, 가장 긴 구간에서 70%로, 긴 구간일수록 높았어요.')
      expect(say(percent([[70, 20], [55, 20], [40, 20]]))).toBe('긍정 비율은 플레이타임이 가장 짧은 구간에서 70%, 가장 긴 구간에서 40%로, 긴 구간일수록 낮았어요.')
    })
    it('중간 구간이 가장 높거나 낮고 양끝도 5%p 이상 다르면 가장 높은 구간과 가장 낮은 구간', () => {
      // 사이버펑크 2077 그래픽·아트: 긍정 89→72→79%
      expect(say(three([[17, 1, 1], [13, 0, 5], [11, 0, 3]]))).toBe('긍정 비율은 플레이타임이 가장 짧은 구간에서 89%로 가장 높았고, 중간 구간에서 72%로 가장 낮았어요.')
      expect(say(percent([[60, 20], [80, 10], [70, 20]]))).toBe('긍정 비율은 플레이타임이 가장 짧은 구간에서 60%로 가장 낮았고, 중간 구간에서 80%로 가장 높았어요.')
      expect(say(percent([[70, 20], [80, 10], [60, 20]]))).toBe('긍정 비율은 플레이타임이 중간인 구간에서 80%로 가장 높았고, 가장 긴 구간에서 60%로 가장 낮았어요.')
    })
    it('경계: 9%p는 범위만, 10%p·11%p는 다른 구간을 짚는다(10%p는 기존 임시 기준)', () => {
      expect(TENTATIVE.trend).toEqual({ gap: 10, flat: 5 })
      expect(say(percent([[86, 10], [90, 7], [95, 4]]))).toBe('긍정 비율은 세 구간 모두 86~95%였어요.')
      // P의 거짓 스토리·세계관·캐릭터: 긍정 86→90→96%
      expect(say(percent([[86, 14], [90, 7], [96, 4]]))).toBe('긍정 비율은 플레이타임이 가장 긴 구간에서 96%였고, 나머지 두 구간에서는 86~90%였어요.')
      expect(say(percent([[89, 5], [96, 4], [100, 0]]))).toBe('긍정 비율은 플레이타임이 가장 짧은 구간에서 89%였고, 나머지 두 구간에서는 96~100%였어요.')
    })
  })

  describe("3) 10%p 미만이면 '비슷하다'는 판단 없이 세 구간의 범위만", () => {
    it('모든 구간에서 부정이 가장 많으면 부정 비율의 범위', () => {
      // 배틀그라운드 업데이트·운영 96→98→94%, 최적화·버그·서버 96→94→87%(폭 9)
      expect(say(three([[1, 0, 24], [1, 0, 44], [2, 1, 44]]))).toBe('부정 비율은 세 구간 모두 94~98%였어요.')
      expect(say(three([[1, 0, 22], [2, 0, 29], [3, 0, 20]]))).toBe('부정 비율은 세 구간 모두 87~96%였어요.')
    })
    it('세 값이 같으면 한 번만 적는다', () => {
      expect(say(three([[9, 3, 3], [9, 3, 3], [9, 3, 3]]))).toBe('긍정 비율은 세 구간 모두 60%였어요.')
    })
    it('비율로 만든 문장은 흐린 글자가 아니다', () => {
      expect(trendSentence(three([[9, 3, 3], [9, 3, 3], [9, 3, 3]])).weak).toBe(false)
      expect(trendSentence(three([[11, 2, 8], [18, 0, 1], [12, 0, 1]])).weak).toBe(false)
    })
  })

  describe('4) 평가가 모자라면 값에 맞는 안내(흐린 글자). 세 구간을 비교하는 문장은 만들지 않는다', () => {
    const MISSING = '일부 구간의 평가 정보를 표시할 수 없어 구간끼리 비교하지 않았어요.'
    it('누락·불일치(null)는 0건으로 치지 않는다', () => {
      expect(trendSentence([null, counts('b2', 0, 0, 0), counts('b3', 0, 0, 0)])).toEqual({ text: MISSING, weak: true })
      expect(say([counts('b1', 60, 20, 20), null, counts('b3', 80, 10, 10)])).toBe(MISSING)
      expect(say([counts('b1', 60, 20, 20), counts('b2', 60, 20, 20)])).toBe(MISSING)
    })
    it('세 구간 모두 0건', () => {
      expect(trendSentence(three([[0, 0, 0], [0, 0, 0], [0, 0, 0]]))).toEqual({ text: '이 요소를 평가한 리뷰가 없어요.', weak: true })
    })
    it('평가가 있지만 세 구간 모두 10건 미만(1·0·2건)', () => {
      // 사이버펑크 2077 난이도: 1건·0건·2건
      expect(trendSentence(three([[1, 0, 0], [0, 0, 0], [0, 0, 2]]))).toEqual({ text: '세 구간 모두 평가가 10건 미만이라 비율을 표시하지 않았어요.', weak: true })
      expect(say(three([[1, 0, 1], [2, 0, 2], [3, 0, 1]]))).toBe('세 구간 모두 평가가 10건 미만이라 비율을 표시하지 않았어요.')
    })
    it('한 구간만 10건 미만이면 그 구간을 짚는다', () => {
      // P의 거짓 규칙·전략: 8건·14건·16건
      expect(trendSentence(three([[4, 1, 3], [10, 1, 3], [10, 2, 4]]))).toEqual({ text: '플레이타임이 가장 짧은 구간은 평가가 8건뿐이라 비율을 표시하지 않았어요.', weak: true })
      expect(say(three([[60, 20, 20], [5, 1, 3], [80, 10, 10]]))).toBe('플레이타임이 중간인 구간은 평가가 9건뿐이라 비율을 표시하지 않았어요.')
      expect(say(three([[60, 20, 20], [70, 10, 20], [1, 0, 0]]))).toBe('플레이타임이 가장 긴 구간은 평가가 1건뿐이라 비율을 표시하지 않았어요.')
    })
    it('일부 구간만 0건이면 "없어"라고 적는다(세 구간 모두 0건과 구분)', () => {
      expect(say(three([[60, 20, 20], [0, 0, 0], [80, 10, 10]]))).toBe('플레이타임이 중간인 구간은 평가가 없어 비율을 표시하지 않았어요.')
    })
    it('두 구간이 10건 미만이면 두 구간과 건수를 짚는다', () => {
      // 사이버펑크 2077 맵·월드: 7건·8건·13건
      expect(say(three([[3, 1, 3], [4, 1, 3], [9, 1, 3]]))).toBe('플레이타임이 가장 짧은 구간(7건)과 중간 구간(8건)은 평가가 10건 미만이라 비율을 표시하지 않았어요.')
      expect(say(three([[0, 0, 0], [9, 1, 3], [4, 1, 3]]))).toBe('플레이타임이 가장 짧은 구간(0건)과 가장 긴 구간(8건)은 평가가 10건 미만이라 비율을 표시하지 않았어요.')
    })
    it('경계: 9건이면 안내, 10건이면 문장', () => {
      expect(trendSentence(three([[60, 20, 20], [5, 1, 3], [80, 10, 10]])).weak).toBe(true)
      expect(say(three([[60, 20, 20], [6, 1, 3], [80, 10, 10]]))).toBe('긍정 비율은 플레이타임이 가장 긴 구간에서 80%였고, 나머지 두 구간에서는 60%였어요.')
    })
    it('안내에는 비율과 구간 비교가 없다', () => {
      const notices = [three([[4, 1, 3], [10, 1, 3], [10, 2, 4]]), three([[3, 1, 3], [4, 1, 3], [9, 1, 3]]), three([[1, 0, 0], [0, 0, 0], [0, 0, 2]]), three([[0, 0, 0], [0, 0, 0], [0, 0, 0]])].map(say)
      for (const text of notices) expect(text).not.toMatch(/%|나머지|일수록|가장 높았|가장 낮았/)
    })
  })

  describe('5) 문장의 모양', () => {
    const samples = [
      three([[11, 2, 8], [18, 0, 1], [12, 0, 1]]),
      three([[22, 1, 30], [39, 9, 20], [39, 7, 12]]),
      three([[17, 1, 1], [13, 0, 5], [11, 0, 3]]),
      three([[8, 0, 9], [21, 1, 4], [25, 0, 1]]),
      three([[1, 0, 24], [1, 0, 44], [2, 1, 44]]),
      three([[30, 60, 10], [20, 60, 20], [10, 60, 30]]),
      three([[4, 1, 3], [10, 1, 3], [10, 2, 4]]),
      three([[0, 0, 0], [0, 0, 0], [0, 0, 0]]),
    ].map(say)

    it('한 문장이고 마침표로 끝난다. 화살표로 세 값을 늘어놓지 않는다', () => {
      for (const text of samples) {
        expect(text.endsWith('.')).toBe(true)
        expect(text.split('.').length).toBe(2)
        expect(text).not.toMatch(/→| · /)
      }
    })
    it("사람을 주어로 쓰지 않고, '비슷'·'과반'·'참고만'이라고 판단하지 않는다", () => {
      for (const text of samples) expect(text).not.toMatch(/사람|비슷|과반|절반|참고만/)
    })
    it('관측값은 지난 일로 적는다("높아요"가 아니라 "높았어요")', () => {
      for (const text of samples) expect(text).not.toMatch(/높아요|낮아요|높아져요|낮아져요/)
    })
  })
})

describe('구간에 넣지 않은 리뷰(플레이타임 없음, 명세 474행)', () => {
  it('표본 수 − 구간 합', () => {
    expect(unbinnedCount(600, [bin('b1', 0, 1, 200), bin('b2', 1, 2, 199), bin('b3', 2, null, 198)])).toBe(3)
    expect(unbinnedCount(600, [bin('b1', 0, 1, 200), bin('b2', 1, 2, 200), bin('b3', 2, null, 200)])).toBe(0)
    expect(unbinnedCount(null, [bin('b1', 0, 1, 200)])).toBe(0)
  })
  it('구간 합이 더 크면 0(지어내지 않고 콘솔에 남긴다)', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(unbinnedCount(100, [bin('b1', 0, 1, 200)])).toBe(0)
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })
})

describe('요소의 구간 건수를 구간 순서로 맞추기', () => {
  const bins = [bin('b1', 0, 1200), bin('b2', 1200, 2640), bin('b3', 2640, null)]
  const aspect = (list: AspectBinCounts[]) => ({ bins: list }) as unknown as AnalysisAspect

  it('응답 순서와 상관없이 b1·b2·b3 순서. 없거나 건수가 맞지 않는 구간은 null', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const broken = { ...counts('b1', 1, 1, 1), evaluated_count: 9 }
    const result = aspectBinsOf(aspect([counts('b3', 3, 0, 0), broken]), bins)
    expect(result.map((item) => item?.bin_id ?? null)).toEqual([null, null, 'b3'])
    warn.mockRestore()
  })
})

describe('구간 평가 건수가 구간 리뷰 수보다 많으면(있을 수 없는 값, 명세 159행)', () => {
  it('그 구간은 null(—)로 두고 콘솔에 남긴다. 125% 같은 값을 그리지 않는다', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const bins = [bin('b1', 0, 1200, 8), bin('b2', 1200, 2640, 200), bin('b3', 2640, null, 200)]
    const aspect = { aspect_id: 'story', bins: [counts('b1', 8, 1, 1), counts('b2', 3, 0, 0), counts('b3', 3, 0, 0)] } as unknown as AnalysisAspect
    expect(aspectBinsOf(aspect, bins).map((item) => item?.bin_id ?? null)).toEqual([null, 'b2', 'b3'])
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })
})

describe('구간을 나눈 방법 설명', () => {
  it('플레이타임이 있는 리뷰 수와 구간마다의 리뷰 수', () => {
    expect(basisText([bin('b1', 0, 1571, 200), bin('b2', 1571, 2948, 199), bin('b3', 2948, null, 200)])).toBe(
      '작성 당시 플레이타임이 있는 리뷰 599건을 플레이타임 순으로 줄 세워, 리뷰 수가 거의 같도록 세 구간으로 나눴어요 (26시간 11분 미만 200건 · 26시간 11분~49시간 8분 199건 · 49시간 8분 이상 200건).',
    )
  })
})
