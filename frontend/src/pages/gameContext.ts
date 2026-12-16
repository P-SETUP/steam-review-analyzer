import { useOutletContext } from 'react-router-dom'
import type { GameAnalysis, GameDetail } from '../api/types'
import type { ShellContext } from '../components/shellContext'
import type { ResourceState } from './useResource'

/** 게임 화면들(요약, 요소별 평가, 상황별 리뷰, 장단점 상세)이 같이 쓰는 값. GameLayout이 한 번만 조회한다. */
export interface GameContext extends ShellContext {
  game: GameDetail
  /** 속성별 건수·요약(/analysis). 화면마다 로딩·오류를 직접 다룬다 */
  analysis: ResourceState<GameAnalysis>
  retryAnalysis: () => void
}

export function useGameContext(): GameContext {
  return useOutletContext<GameContext>()
}
