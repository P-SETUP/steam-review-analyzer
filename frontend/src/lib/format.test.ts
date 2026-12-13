import { describe, expect, it } from 'vitest'
import { ASPECTS } from '../constants/aspects'
import { formatDate, formatKst, formatPlaytime, formatScore, josa, rateLabel, UNKNOWN_TIME } from './format'
import { ratePercent } from './rates'

describe('비율 표기 (설계서 4-5절: 화면 숫자만 반올림)', () => {
  it('세 가지 방식', () => {
    expect(rateLabel(55, 62, 'percent')).toBe('89%')
    expect(rateLabel(55, 62, 'count')).toBe('62건 중 55건')
    expect(rateLabel(55, 62, 'both')).toBe('89% · 55건')
    expect(rateLabel(55, 62)).toBe('89% · 55건')
  })

  it('평가 0건은 0%가 아니라 비율 없음(null)이다', () => {
    expect(rateLabel(0, 0, 'both')).toBeNull()
    expect(rateLabel(0, 0, 'count')).toBeNull()
    expect(rateLabel(0, 10, 'percent')).toBe('0%')
  })

  it('큰 건수는 쉼표를 넣는다', () => {
    expect(rateLabel(1234, 2000, 'count')).toBe('2,000건 중 1,234건')
    expect(rateLabel(1234, 2000, 'both')).toBe('62% · 1,234건')
  })

  it('세 감성을 따로 반올림한 합이 99, 100, 101이 되어도 억지로 맞추지 않는다', () => {
    const sum = (p: number, u: number, n: number) => [p, u, n].map((x) => ratePercent(x, p + u + n)!).reduce((a, b) => a + b)
    expect(sum(1, 1, 1)).toBe(99) // 33 + 33 + 33
    expect(sum(1, 1, 2)).toBe(100) // 25 + 25 + 50
    expect(sum(1, 1, 4)).toBe(101) // 17 + 17 + 67
    expect([1, 1, 4].map((x) => rateLabel(x, 6, 'percent'))).toEqual(['17%', '17%', '67%'])
  })
})

describe('추천 점수 표기', () => {
  it('서버의 소수 첫째 자리를 그대로 적고 정수로 줄이지 않는다', () => {
    expect(formatScore(71.4)).toBe('71.4')
    expect(formatScore(58)).toBe('58.0')
    expect(formatScore(100)).toBe('100.0')
    expect(formatScore(0)).toBe('0.0')
  })
})

describe('플레이타임 표시', () => {
  it('1시간 미만은 분으로 적는다', () => {
    expect([0, 15, 59].map(formatPlaytime)).toEqual(['0분', '15분', '59분'])
  })

  it('1시간 이상 2시간 미만은 시간과 분으로 정확히 적는다', () => {
    expect([60, 61, 90, 117, 119].map(formatPlaytime)).toEqual(['1시간', '1시간 1분', '1시간 30분', '1시간 57분', '1시간 59분'])
  })

  it('2시간 미만인 값은 2시간으로 보이지 않는다', () => {
    for (let minutes = 0; minutes < 120; minutes += 1) expect(formatPlaytime(minutes)).not.toBe('2시간')
  })

  it('2시간 이상은 기존 방식이다(10시간 미만은 소수 첫째 자리, 그 이상은 시간 단위)', () => {
    expect([120, 121, 150, 599, 600, 2760, 72000].map(formatPlaytime)).toEqual(['2시간', '2시간', '2.5시간', '10시간', '10시간', '46시간', '1,200시간'])
  })
})

describe('시각 표시', () => {
  it('ISO 시각을 한국 시각으로 적는다', () => {
    expect(formatKst('2026-12-06T12:00:00+09:00')).toBe('2026.12.06 12:00')
    expect(formatDate('2026-12-06T23:30:00+09:00')).toBe('2026.12.06')
  })

  it('날짜로 읽을 수 없는 값은 예외 없이 확인 불가로 적는다 (ISSUE-024)', () => {
    for (const value of [undefined, null, '', '어제', 12]) {
      expect(formatKst(value as unknown as string)).toBe(UNKNOWN_TIME)
      expect(formatDate(value as unknown as string)).toBe(UNKNOWN_TIME)
    }
  })
})

// ---------- 5단계에서 더한 것 ----------

describe('조사 고르기(게임 요약의 문장, FE 담당자 결정 2026-12-13)', () => {
  it('받침이 있으면 은·을·이에요, 없으면 는·를·예요. "도"는 늘 같다', () => {
    expect([josa('난이도', 'topic'), josa('난이도', 'object'), josa('난이도', 'copula'), josa('난이도', 'also')]).toEqual(['는', '를', '예요', '도'])
    expect([josa('규칙·전략', 'topic'), josa('규칙·전략', 'object'), josa('규칙·전략', 'copula'), josa('규칙·전략', 'also')]).toEqual(['은', '을', '이에요', '도'])
  })

  it('요소 15개 이름 전부', () => {
    const topic = Object.fromEntries(Object.values(ASPECTS).map((aspect) => [aspect.name, josa(aspect.name, 'topic') + josa(aspect.name, 'object')]))
    expect(topic).toEqual({
      '조작·전투': '는를',
      '규칙·전략': '은을',
      난이도: '는를',
      '밸런스·운': '은을',
      콘텐츠: '는를',
      '성장·진행 속도': '는를',
      '맵·월드': '는를',
      '스토리·세계관·캐릭터': '는를',
      '그래픽·아트': '는를',
      '사운드·분위기': '는를',
      '최적화·버그·서버': '는를',
      'UI·편의·안내': '는를',
      '멀티플레이·유저 환경': '은을',
      '업데이트·운영': '은을',
      '가격·과금': '은을',
    })
  })

  it('숫자와 %로 끝나는 값은 읽는 소리로 고른다(걱정 문단의 끝맺음)', () => {
    expect(josa('부정 39%', 'copula')).toBe('예요') // 퍼센트
    expect(josa('20건 중 부정 5건', 'copula')).toBe('이에요')
    expect(josa('평가 없음', 'copula')).toBe('이에요')
    expect(['0', '1', '3', '6', '7', '8'].map((digit) => josa(digit, 'topic'))).toEqual(['은', '은', '은', '은', '은', '은'])
    expect(['2', '4', '5', '9'].map((digit) => josa(digit, 'topic'))).toEqual(['는', '는', '는', '는'])
  })

  it('한글·숫자·%가 아닌 글자로 끝나면 받침이 없는 것으로 본다(지어내지 않고 한쪽으로 정함)', () => {
    expect(josa('UI', 'topic')).toBe('는')
    expect(josa('', 'topic')).toBe('는')
  })
})
