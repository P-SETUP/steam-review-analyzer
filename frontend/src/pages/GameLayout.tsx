import { useEffect, useRef } from 'react'
import { Outlet, useLocation, useNavigationType, useParams } from 'react-router-dom'
import { GameTabs } from '../components/GameTabs'
import { StatusMessage } from '../components/StatusMessage'
import { useShell } from '../components/shellContext'
import type { GameContext } from './gameContext'
import { useGame } from './useGame'

/** 게임 화면 공통 틀: 주소의 게임 번호 검사와 기본 정보 조회, 상태 화면, 화면 메뉴. */
export function GameLayout() {
  const { appId } = useParams()
  const { state, retry } = useGame(appId)
  const { openPreferences } = useShell()
  const { pathname } = useLocation()
  const navigationType = useNavigationType()

  // 메뉴나 링크로 다른 게임 화면에 가면 맨 위부터 보여 준다. 뒤로·앞으로 가기는 브라우저가 되돌린 위치를 둔다
  // 상세 분석의 내부 탭을 오갈 때는 같은 화면 안의 전환이므로 위치를 그대로 둔다
  const screen = pathname.replace(/\/analysis\/.*$/, '/analysis')
  const typeRef = useRef(navigationType)
  useEffect(() => {
    typeRef.current = navigationType
  })
  // 화면이 바뀔 때만 실행한다. 이동 방식(PUSH→REPLACE)만 바뀐 것으로는 위치를 건드리지 않는다
  useEffect(() => {
    if (typeRef.current !== 'POP') window.scrollTo(0, 0)
  }, [screen])

  if (state.status === 'loading') return <StatusMessage title="게임 정보를 불러오는 중이에요" />
  if (state.status === 'not_found') {
    return <StatusMessage title="게임을 찾을 수 없어요" detail="주소의 게임 번호를 다시 확인해 주세요." />
  }
  if (state.status === 'error') {
    return (
      <StatusMessage title="게임 정보를 불러오지 못했어요" detail={state.message}>
        {state.retryable && (
          <button type="button" className="retry" onClick={retry}>
            다시 시도
          </button>
        )}
      </StatusMessage>
    )
  }
  const { game } = state
  return (
    <>
      <GameTabs appId={game.app_id} />
      <Outlet context={{ game, openPreferences } satisfies GameContext} />
    </>
  )
}
