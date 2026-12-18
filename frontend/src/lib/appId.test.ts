import { describe, expect, it } from 'vitest'
import { parseAppId } from './appId'

describe('주소의 게임 번호 검사', () => {
  it.each([
    ['578080', 578080],
    ['9999003', 9999003],
    ['1', 1],
    ['9007199254740991', Number.MAX_SAFE_INTEGER],
  ])('정상 번호 %s는 그대로 숫자가 된다', (value, expected) => {
    expect(parseAppId(value)).toBe(expected)
  })

  it.each([
    ['0', '0'],
    ['음수', '-5'],
    ['소수', '12.5'],
    ['문자열', 'abc'],
    ['숫자 뒤 문자', '578080abc'],
    ['지수 표기', '1e3'],
    ['16진수', '0x10'],
    ['부호', '+5'],
    ['공백', ' 5'],
    ['앞자리 0', '0578080'],
    ['빈 값', ''],
    ['안전한 정수 초과', '9007199254740992'],
    ['정밀도가 깨지는 값', '9007199254740993'],
    ['22자리', '1000000000000000000000'],
  ])('%s(%s)는 null이다', (_name, value) => {
    expect(parseAppId(value)).toBeNull()
  })

  it('값이 없으면 null이다', () => {
    expect(parseAppId(undefined)).toBeNull()
  })

  it('받아들인 번호는 문자열로 되돌려도 원래 주소와 같다(다른 게임을 조회하지 않는다)', () => {
    for (const value of ['578080', '1627720', '9007199254740991']) expect(String(parseAppId(value))).toBe(value)
  })
})
