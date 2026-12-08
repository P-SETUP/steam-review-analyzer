import { useOutletContext } from 'react-router-dom'
import type { GameDetail } from '../api/types'
import type { ShellContext } from '../components/shellContext'

/** 게임 화면들(홈, 입문 가이드, 주요 불만)이 같이 쓰는 값. 게임 기본 정보는 GameLayout이 한 번만 조회한다. */
export interface GameContext extends ShellContext {
  game: GameDetail
}

export function useGameContext(): GameContext {
  return useOutletContext<GameContext>()
}
