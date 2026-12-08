import { useOutletContext } from 'react-router-dom'

export interface ShellContext {
  openPreferences: () => void
}

/** 화면에서 선호도 조사를 열 때 쓴다 */
export function useShell(): ShellContext {
  return useOutletContext<ShellContext>()
}
