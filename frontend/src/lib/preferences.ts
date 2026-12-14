import { useSyncExternalStore } from 'react'
import { isAspectId, type AspectId } from '../constants/aspects'

/** 선호도 조사 결과. 배열 순서가 1·2순위다. */
export interface Preferences {
  positive: [AspectId, AspectId]
  negative: [AspectId, AspectId]
}

const STORAGE_KEY = 'setup.preferences.v1'

/** 저장된 값이나 바깥에서 온 값을 검사한다. 추천 API가 받지 않는 모양(개수 오류·없는 속성·중복)이면 null. */
export function parsePreferences(value: unknown): Preferences | null {
  if (typeof value !== 'object' || value === null) return null
  const { positive, negative } = value as { positive?: unknown; negative?: unknown }
  if (!Array.isArray(positive) || !Array.isArray(negative)) return null
  if (positive.length !== 2 || negative.length !== 2) return null
  const all = [...positive, ...negative]
  if (!all.every(isAspectId)) return null
  if (new Set(all).size !== 4) return null
  return { positive: [all[0], all[1]], negative: [all[2], all[3]] }
}

// 선호도를 저장하는 API가 없어 브라우저에만 둔다(프론트 제안).
// 지금 적용 중인 값은 메모리(current)가 기준이다. 저장소는 처음 한 번 읽을 때와 보관할 때만 쓴다.
// 그래서 저장소를 읽거나 쓰지 못해도 이번 방문 동안의 선호도와 추천은 그대로 동작한다.

/** 지금 적용 중인 선호도. undefined는 아직 저장소를 읽지 않았다는 뜻이다 */
let current: Preferences | null | undefined
/** 지금 값이 저장소에 보관돼 있는지. 저장에 실패하면 false가 되고, 다음 저장이 성공하면 true로 돌아온다 */
let persisted = true
const listeners = new Set<() => void>()

function load(): Preferences | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw === null ? null : parsePreferences(JSON.parse(raw))
  } catch {
    // 저장소를 읽지 못하거나 값이 깨져 있으면 조사하지 않은 것으로 본다
    return null
  }
}

function emit() {
  listeners.forEach((listener) => listener())
}

/** 지금 적용 중인 선호도. 아직 조사하지 않았으면 null. */
export function getPreferences(): Preferences | null {
  if (current === undefined) current = load()
  return current
}

/** 지금 선호도가 브라우저에 저장돼 있는지 */
export function arePreferencesSaved(): boolean {
  return persisted
}

/** 선호도를 적용하고 저장을 시도한다. 적용은 항상 되고, 저장에 실패하면 false를 돌려준다. */
export function savePreferences(preferences: Preferences): boolean {
  current = preferences
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences))
    persisted = true
  } catch {
    // 용량 초과·저장 차단. 새로고침 전까지는 메모리 값으로 동작한다
    persisted = false
  }
  emit()
  return persisted
}

/**
 * 다른 탭이 저장소를 바꿨을 때(storage 이벤트). 이 탭의 값이 저장돼 있을 때만 따라간다.
 * 저장에 실패한 상태라면 저장소에 없는 이 탭의 선택이 우선이다.
 */
export function applyStorageChange(key: string | null, newValue: string | null) {
  if (key !== STORAGE_KEY || !persisted) return
  try {
    current = newValue === null ? null : parsePreferences(JSON.parse(newValue))
  } catch {
    current = null
  }
  emit()
}

const onStorage = (event: StorageEvent) => applyStorageChange(event.key, event.newValue)

/** 값이 바뀌면 알려 준다. 구독자가 하나라도 있는 동안만 storage 이벤트를 듣는다. */
export function subscribePreferences(listener: () => void) {
  listeners.add(listener)
  if (listeners.size === 1) window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) window.removeEventListener('storage', onStorage)
  }
}

/** 적용 중인 선호도. 추천 목록·홈 배지 등 선호도를 쓰는 화면은 모두 이 훅을 쓴다. */
export function usePreferences(): Preferences | null {
  return useSyncExternalStore(subscribePreferences, getPreferences, () => null)
}

/** 지금 선호도가 브라우저에 저장돼 있는지. 저장 실패 안내에 쓴다. */
export function usePreferencesSaved(): boolean {
  return useSyncExternalStore(subscribePreferences, arePreferencesSaved, () => true)
}

/** 테스트용: 새로고침한 것처럼 메모리 상태를 비운다 */
export function resetPreferencesForTest() {
  current = undefined
  persisted = true
  listeners.clear()
}
