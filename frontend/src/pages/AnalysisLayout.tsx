import { useMemo } from 'react'
import { NavLink, useMatch } from 'react-router-dom'
import { fetchAnalysis } from '../api/client'
import { AspectAnalysis } from '../components/analysis/AspectAnalysis'
import { PlaytimeAnalysis } from '../components/analysis/PlaytimeAnalysis'
import { GameSubHero } from '../components/GameSubHero'
import { buildAnalysisModel } from '../lib/analysisBins'
import { usePreferences } from '../lib/preferences'
import { useGameContext } from './gameContext'
import { useResource } from './useResource'

/**
 * 상세 분석(A안): 메뉴 하나 안에 내부 탭 '속성별 평가'와 '플레이타임별 비교'.
 * 분석 응답은 여기서 한 번만 조회해 두 탭에 넘긴다(탭을 오가도 다시 조회하지 않는다).
 * 두 탭은 서로 모르는 독립 컴포넌트다. 둘 다 올려 두고 주소에 맞는 쪽만 보여 주므로, 탭을 오가도 고른 구간·정렬·열어 둔 리뷰가 유지된다(v22와 같다).
 */
export function AnalysisLayout() {
  const { game, openPreferences } = useGameContext()
  const preferences = usePreferences()
  const { state, retry } = useResource(fetchAnalysis, game.app_id)
  const onPlaytime = useMatch('/games/:appId/analysis/playtime') !== null
  const data = state.status === 'ready' ? state.data : null
  const model = useMemo(() => (data ? buildAnalysisModel(data) : null), [data])
  const base = `/games/${game.app_id}/analysis`

  return (
    <>
      <GameSubHero
        game={game}
        label="상세 분석"
        title={onPlaytime ? '플레이타임에 따라 평가는 어떻게 다를까요?' : '게임의 각 속성은 어떤 평가를 받았을까요?'}
        description={
          onPlaytime
            ? '서로 다른 플레이타임의 이용자들이 남긴 평가를 비교해 보세요.'
            : '원하는 플레이타임 구간을 선택하고 속성별 감성 평가를 확인하세요.'
        }
      />
      <nav className="an-tabs" aria-label="상세 분석 보기">
        <NavLink to={base} end replace className={({ isActive }) => (isActive ? 'an-tab active' : 'an-tab')}>
          속성별 평가
        </NavLink>
        <NavLink to={`${base}/playtime`} replace className={({ isActive }) => (isActive ? 'an-tab active' : 'an-tab')}>
          플레이타임별 비교
        </NavLink>
      </nav>
      {(state.status === 'loading' || state.status === 'idle') && (
        <p className="list-note" role="status">
          상세 분석을 불러오는 중이에요.
        </p>
      )}
      {state.status === 'error' && (
        <div className="notice sub-state" role="status">
          <p>상세 분석을 불러오지 못했어요. {state.message}</p>
          {state.retryable && (
            <button type="button" className="btn-outline" onClick={retry}>
              다시 시도
            </button>
          )}
        </div>
      )}
      {data !== null &&
        (model === null ? (
          <p className="notice sub-state">
            {data.bins !== null && data.aspects !== null
              ? '플레이타임 구간 정보를 확인하지 못했어요. 구간이 네 개가 아니거나 경계가 서로 맞지 않아요.'
              : data.analysis_status === 'overall_only'
                ? '이 게임은 전체 집계만 있어요. 플레이타임 구간별 상세 분석 데이터가 현재 제공되지 않아요.'
                : data.analysis_status === 'not_analyzed'
                  ? '아직 분석 데이터가 없는 게임이에요. 상세 분석은 현재 제공되지 않아요.'
                  : '상세 분석 정보를 확인하지 못했어요.'}
          </p>
        ) : (
          <>
            <div hidden={onPlaytime}>
              <AspectAnalysis appId={game.app_id} model={model} preferences={preferences} onOpenPreferences={openPreferences} />
            </div>
            <div hidden={!onPlaytime}>
              <PlaytimeAnalysis appId={game.app_id} model={model} preferences={preferences} onOpenPreferences={openPreferences} />
            </div>
          </>
        ))}
    </>
  )
}
