import { useEffect, useRef } from 'react'
import { Link, Outlet, useLocation, useMatch, useNavigationType, useParams } from 'react-router-dom'
import { fetchAnalysis } from '../api/client'
import { StatusMessage } from '../components/StatusMessage'
import { useShell } from '../components/shellContext'
import { analysisNotice } from './analysisNotice'
import type { GameContext } from './gameContext'
import { useGame } from './useGame'
import { useResource } from './useResource'

/**
 * 게임 화면 공통 틀: 주소의 게임 번호 검사, 기본 정보와 분석 집계 조회, 상태 화면. 탭은 머리줄(Shell)에 있다.
 * 분석 상태(명세 1-7절)는 여기 한 곳에서 판단한다.
 * - ready: 요소별 집계(/analysis)를 받아 하위 화면에 넘긴다
 * - overall_only, not_analyzed: /analysis를 부르지 않는다(데이터 필드가 null로 온다). 게임 요약은 받은 게임 정보로 그리고,
 *   나머지 탭은 안내만 보인다
 */
export function GameLayout() {
  const { appId } = useParams()
  const { state, retry } = useGame(appId)
  const { openPreferences } = useShell()
  const onSummary = useMatch('/games/:appId') !== null
  // 요소별 집계가 있는 게임일 때만 부른다
  const analyzedId = state.status === 'ready' && state.game.analysis_status === 'ready' ? state.game.app_id : null
  const { state: analysis, retry: retryAnalysis } = useResource(fetchAnalysis, analyzedId)
  const { pathname } = useLocation()
  const navigationType = useNavigationType()

  // 메뉴나 링크로 다른 게임 화면에 가면 맨 위부터 보여 준다. 뒤로·앞으로 가기는 브라우저가 되돌린 위치를 둔다
  const screen = pathname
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
  if (game.analysis_status !== 'ready' && !onSummary) {
    const notice = analysisNotice(game.analysis_status)
    return (
      <StatusMessage title={notice.title} detail={notice.detail}>
        <p>
          <Link className="linkbtn" to={`/games/${game.app_id}`}>
            {game.name_ko} 기본 정보 보기 →
          </Link>
        </p>
      </StatusMessage>
    )
  }
  return <Outlet context={{ game, analysis, retryAnalysis, openPreferences } satisfies GameContext} />
}
