import { useCallback, useSyncExternalStore } from 'react'

/** CSS 미디어 조건이 지금 맞는지. 화면 폭에 따라 DOM 순서를 바꿔야 할 때만 쓴다 */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (notify: () => void) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', notify)
      return () => list.removeEventListener('change', notify)
    },
    [query],
  )
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches)
}
