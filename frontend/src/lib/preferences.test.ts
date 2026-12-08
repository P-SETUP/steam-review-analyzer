import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchRecommendations } from '../api/client'
import { draftFrom, draftToPreferences, emptyDraft, toggleDraft } from './preferenceDraft'
import {
  applyStorageChange,
  arePreferencesSaved,
  getPreferences,
  resetPreferencesForTest,
  savePreferences,
  subscribePreferences,
  type Preferences,
} from './preferences'

const KEY = 'setup.preferences.v1'
const A: Preferences = { positive: ['story', 'art'], negative: ['tech', 'price'] }
const B: Preferences = { positive: ['story', 'art'], negative: ['multiplayer', 'price'] }
const C: Preferences = { positive: ['control_combat', 'rules'], negative: ['difficulty', 'content'] }
const D: Preferences = { positive: ['art', 'story'], negative: ['ui', 'balance'] }

/** 고장을 켜고 끌 수 있는 가짜 저장소. data는 실제로 보관된 값이다 */
function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  const fail = { read: false, write: false }
  const storage = {
    getItem(key: string) {
      if (fail.read) throw new DOMException('denied', 'SecurityError')
      return data.get(key) ?? null
    },
    setItem(key: string, value: string) {
      if (fail.write) throw new DOMException('quota', 'QuotaExceededError')
      data.set(key, value)
    },
  }
  return { data, fail, storage }
}

function install(initial?: Record<string, string>) {
  const fake = fakeStorage(initial)
  vi.stubGlobal('localStorage', fake.storage)
  return fake
}

/** 새로고침: 메모리 상태만 비운다. 저장소에 보관된 값은 남는다 */
const reload = () => resetPreferencesForTest()

beforeEach(() => {
  vi.stubGlobal('window', { addEventListener: vi.fn(), removeEventListener: vi.fn() })
  resetPreferencesForTest()
})
afterEach(() => vi.unstubAllGlobals())

describe('선호도 저장·읽기 (정상 저장소)', () => {
  it('저장값이 없으면 null이고, 저장하면 적용과 보관이 모두 된다', () => {
    const { data } = install()
    expect(getPreferences()).toBeNull()
    expect(savePreferences(A)).toBe(true)
    expect(getPreferences()).toEqual(A)
    expect(arePreferencesSaved()).toBe(true)
    expect(JSON.parse(data.get(KEY)!)).toEqual(A)
  })

  it('새로고침해도 저장한 값을 다시 읽는다', () => {
    install({ [KEY]: JSON.stringify(A) })
    expect(getPreferences()).toEqual(A)
    savePreferences(B)
    reload()
    expect(getPreferences()).toEqual(B)
  })

  it('값이 같으면 같은 객체를 돌려준다(화면이 불필요하게 다시 그려지지 않는다)', () => {
    install({ [KEY]: JSON.stringify(A) })
    expect(getPreferences()).toBe(getPreferences())
  })
})

describe('저장소가 고장 났을 때도 선호도는 적용된다', () => {
  it('읽기만 실패: 처음에는 null, 저장한 뒤에는 새 값을 쓴다', () => {
    const { fail, data } = install({ [KEY]: JSON.stringify(A) })
    fail.read = true
    expect(getPreferences()).toBeNull()
    expect(savePreferences(B)).toBe(true)
    // 수정 전에는 여기서 다시 저장소를 읽다 실패해 null로 돌아갔다(조사 창이 닫히지 않던 결함)
    expect(getPreferences()).toEqual(B)
    expect(JSON.parse(data.get(KEY)!)).toEqual(B)
  })

  it('쓰기만 실패: 새 값을 쓰고, 저장되지 않았다고 알린다', () => {
    const { fail, data } = install()
    fail.write = true
    expect(savePreferences(A)).toBe(false)
    // 최초 결함: 메모리에 넣은 값을 바로 다음 읽기가 저장소 값(null)으로 덮어썼다
    expect(getPreferences()).toEqual(A)
    expect(arePreferencesSaved()).toBe(false)
    expect(data.has(KEY)).toBe(false)
  })

  it('읽기·쓰기 모두 실패', () => {
    const { fail } = install()
    fail.read = true
    fail.write = true
    expect(getPreferences()).toBeNull()
    expect(savePreferences(A)).toBe(false)
    expect(getPreferences()).toEqual(A)
    savePreferences(B)
    expect(getPreferences()).toEqual(B)
  })

  it('localStorage에 접근하는 것 자체가 예외', () => {
    vi.unstubAllGlobals()
    vi.stubGlobal('window', { addEventListener: vi.fn(), removeEventListener: vi.fn() })
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('denied', 'SecurityError')
      },
    })
    try {
      expect(getPreferences()).toBeNull()
      expect(savePreferences(A)).toBe(false)
      expect(getPreferences()).toEqual(A)
      expect(arePreferencesSaved()).toBe(false)
    } finally {
      Reflect.deleteProperty(globalThis, 'localStorage')
    }
  })

  it('기존 A가 있는데 B 저장에 실패: 지금은 B, 저장소는 A, 새로고침하면 A', () => {
    const { fail, data } = install({ [KEY]: JSON.stringify(A) })
    expect(getPreferences()).toEqual(A)
    fail.write = true
    expect(savePreferences(B)).toBe(false)
    // 최초 결함의 다른 모습: 변경이 안내 없이 버려지고 A가 계속 쓰였다
    expect(getPreferences()).toEqual(B)
    expect(JSON.parse(data.get(KEY)!)).toEqual(A)
    reload()
    expect(getPreferences()).toEqual(A)
    expect(arePreferencesSaved()).toBe(true)
  })

  it('저장 실패 뒤 B → C → D로 바꾸면 매번 최신 값이고 구독자에게 알린다', () => {
    const { fail, data } = install({ [KEY]: JSON.stringify(A) })
    const listener = vi.fn()
    subscribePreferences(listener)
    fail.write = true
    for (const next of [B, C, D]) {
      savePreferences(next)
      expect(getPreferences()).toEqual(next)
      expect(arePreferencesSaved()).toBe(false)
    }
    expect(listener).toHaveBeenCalledTimes(3)
    expect(JSON.parse(data.get(KEY)!)).toEqual(A)
  })

  it('저장 실패 뒤 저장소가 돌아오면 다음 저장에서 복구된다', () => {
    const { fail, data } = install({ [KEY]: JSON.stringify(A) })
    fail.write = true
    savePreferences(B)
    expect(arePreferencesSaved()).toBe(false)
    fail.write = false
    expect(savePreferences(C)).toBe(true)
    expect(arePreferencesSaved()).toBe(true)
    expect(JSON.parse(data.get(KEY)!)).toEqual(C)
    reload()
    expect(getPreferences()).toEqual(C)
  })
})

describe('저장된 값이 잘못됐을 때', () => {
  it.each([
    ['손상된 JSON', '{"positive":["story"'],
    ['같은 속성이 양쪽에 있음', JSON.stringify({ positive: ['story', 'art'], negative: ['art', 'price'] })],
    ['개수가 틀림', JSON.stringify({ positive: ['story'], negative: ['tech', 'price'] })],
    ['없는 속성', JSON.stringify({ positive: ['story', 'fun'], negative: ['tech', 'price'] })],
    ['객체가 아님', '"story,art"'],
  ])('%s: 조사하지 않은 것으로 보고, 저장하면 정상 값으로 덮어쓴다', (_name, raw) => {
    const { data } = install({ [KEY]: raw })
    expect(getPreferences()).toBeNull()
    expect(savePreferences(A)).toBe(true)
    expect(getPreferences()).toEqual(A)
    expect(JSON.parse(data.get(KEY)!)).toEqual(A)
  })
})

describe('조사 창의 초안은 확정 선호도와 따로 논다', () => {
  it('창에서 고르다가 취소하거나 전체 초기화해도 확정 값과 저장소는 그대로다', () => {
    const { data } = install({ [KEY]: JSON.stringify(A) })
    const before = data.get(KEY)
    let draft = draftFrom(getPreferences())
    draft = toggleDraft(draft, 'negative', 'tech') // 해제
    draft = toggleDraft(draft, 'negative', 'multiplayer')
    expect(draft.negative).toEqual(['price', 'multiplayer'])
    draft = emptyDraft() // 전체 초기화
    expect(draftToPreferences(draft)).toBeNull()
    // 취소: 저장 함수를 부르지 않고 닫는다
    expect(getPreferences()).toEqual(A)
    expect(data.get(KEY)).toBe(before)
  })

  it('초안은 확정 값의 배열을 공유하지 않는다', () => {
    install({ [KEY]: JSON.stringify(A) })
    const saved = getPreferences()!
    const draft = draftFrom(saved)
    draft.positive.pop()
    expect(saved.positive).toEqual(['story', 'art'])
  })

  it('1순위를 해제하면 2순위가 1순위가 되고, 다시 고르면 2순위로 붙는다', () => {
    let draft = draftFrom(A)
    draft = toggleDraft(draft, 'positive', 'story')
    expect(draft.positive).toEqual(['art'])
    draft = toggleDraft(draft, 'positive', 'story')
    expect(draftToPreferences(draft)).toEqual({ positive: ['art', 'story'], negative: ['tech', 'price'] })
  })

  it('세 번째 선택과 다른 질문에서 고른 속성은 받지 않는다', () => {
    const draft = draftFrom(A)
    expect(toggleDraft(draft, 'positive', 'sound')).toBe(draft)
    expect(toggleDraft({ positive: ['story'], negative: ['tech', 'price'] }, 'positive', 'tech').positive).toEqual(['story'])
  })

  it('네 개를 다 고르기 전에는 적용할 값이 없다', () => {
    expect(draftToPreferences({ positive: ['story', 'art'], negative: ['tech'] })).toBeNull()
  })
})

describe('추천 요청은 지금 적용 중인 선호도를 쓴다', () => {
  const requested = async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      void input
      return new Response(JSON.stringify({ total: 0, items: [] }), { status: 200, headers: { 'content-type': 'application/json' } })
    })
    vi.stubGlobal('fetch', fetchMock)
    const now = getPreferences()!
    await fetchRecommendations(now.positive, now.negative)
    return decodeURIComponent(String(fetchMock.mock.calls[0][0]))
  }

  it('저장에 실패해도 요청값은 새 선호도다(기존 저장값 A가 아니다)', async () => {
    const { fail } = install({ [KEY]: JSON.stringify(A) })
    fail.write = true
    savePreferences(B)
    expect(await requested()).toContain('/api/recommendations?positive=story,art&negative=multiplayer,price')
  })

  it('읽기가 실패해도 조사 뒤 요청값은 고른 선호도다', async () => {
    const { fail } = install()
    fail.read = true
    savePreferences(D)
    expect(await requested()).toContain('/api/recommendations?positive=art,story&negative=ui,balance')
  })

  it('순서(1·2순위)가 요청값에 그대로 간다', async () => {
    install()
    savePreferences({ positive: ['art', 'story'], negative: ['price', 'tech'] })
    expect(await requested()).toContain('positive=art,story&negative=price,tech')
  })
})

describe('다른 탭에서 저장소가 바뀌었을 때(storage 이벤트)', () => {
  it('이 탭의 값이 저장돼 있으면 다른 탭의 변경을 따라간다', () => {
    install({ [KEY]: JSON.stringify(A) })
    const listener = vi.fn()
    subscribePreferences(listener)
    expect(getPreferences()).toEqual(A)
    applyStorageChange(KEY, JSON.stringify(C))
    expect(getPreferences()).toEqual(C)
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('이 탭이 저장에 실패한 상태면 저장소의 값이 지금 선택을 덮어쓰지 않는다', () => {
    const { fail } = install({ [KEY]: JSON.stringify(A) })
    fail.write = true
    savePreferences(B)
    applyStorageChange(KEY, JSON.stringify(C))
    expect(getPreferences()).toEqual(B)
  })

  it('다른 키의 변경은 무시하고, 값이 지워지거나 깨지면 조사 전 상태가 된다', () => {
    install({ [KEY]: JSON.stringify(A) })
    getPreferences()
    applyStorageChange('other.key', JSON.stringify(C))
    expect(getPreferences()).toEqual(A)
    applyStorageChange(KEY, '{broken')
    expect(getPreferences()).toBeNull()
    applyStorageChange(KEY, JSON.stringify(C))
    applyStorageChange(KEY, null)
    expect(getPreferences()).toBeNull()
  })

  it('구독자가 있는 동안만 storage 이벤트를 듣는다', () => {
    install()
    const off1 = subscribePreferences(() => {})
    const off2 = subscribePreferences(() => {})
    expect(window.addEventListener).toHaveBeenCalledTimes(1)
    off1()
    expect(window.removeEventListener).not.toHaveBeenCalled()
    off2()
    expect(window.removeEventListener).toHaveBeenCalledTimes(1)
  })
})
