import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import type { Caution, Strength } from '../api/types'
import { Icon } from '../components/Icon'
import { AreaMessage } from '../components/StatusMessage'
import { ASPECTS, isAspectId, type AspectId } from '../constants/aspects'
import { sideCountProblem, tierOf } from '../lib/aspectStats'
import { rateLabel } from '../lib/format'
import { usePreferences } from '../lib/preferences'
import { ratePercent } from '../lib/rates'
import { rankOf } from '../lib/recommendList'
import { analysisNotice } from './analysisNotice'
import { useGameContext } from './gameContext'
import { GameHero } from './summary/GameHero'
import { MyCriteria } from './summary/MyCriteria'
import { useRecommendations } from './useRecommendations'

/**
 * 게임 요약. 위쪽(게임 정보), '내 기준으로 본 평가'(문단과 요소 카드 4장, 5단계), '이 게임 전체로 보면'(서버가 고른 장점·주의, 2단계).
 * 이전 설명(2단계): '내 기준으로 본 평가' 자리는 비워 두고 안내만 둔다.
 */
export function SummaryPage() {
  const { game, analysis, retryAnalysis, openPreferences } = useGameContext()
  const preferences = usePreferences()
  // 위쪽의 추천 순위(화면에는 순위만 적는다): 추천 목록과 같은 요청(지금 선호도)의 응답에서 이 게임을 찾는다. 목록에서 왔으면 기억한 응답을 쓰고,
  // 주소로 바로 들어왔거나 선호도를 바꿨으면 새로 받는다. 선호도가 없으면 요청하지 않는다. 받는 중·실패면 그리지 않는다
  const recommendations = useRecommendations(preferences).state
  const rank = recommendations.status === 'ready' ? rankOf(recommendations.data.items, game.app_id) : null
  const analyzed = game.analysis_status === 'ready'
  const notice = analyzed ? null : analysisNotice(game.analysis_status)
  return (
    <section className="summarypage">
      <GameHero game={game} rank={rank} />
      {notice && <AreaMessage title={notice.title} detail={notice.detail} />}
      {analyzed && <MyCriteria appId={game.app_id} preferences={preferences} analysis={analysis} onRetry={retryAnalysis} onPick={openPreferences} />}
      {game.strengths !== null && game.cautions !== null && (
        <Overall
          appId={game.app_id}
          linked={analyzed}
          strengths={game.strengths}
          cautions={game.cautions}
          mine={preferences ? [...preferences.positive, ...preferences.negative] : []}
        />
      )}
    </section>
  )
}

/**
 * '이 게임 전체로 보면': 서버가 고른 장점·주의(명세 3-2절). 고르는 일은 서버가 하고 FE는 순서 그대로 보인다.
 * linked: 분석 완료(ready)일 때만 요소별 평가·장단점 상세로 가는 링크를 둔다. overall_only면 링크 없이 보인다(2단계 보완 B).
 * 모르는 요소 id는 빼고(H), 건수가 맞지 않는 줄은 건수 대신 안내를 보인다(G). 둘 다 콘솔에 남기고 값을 고쳐 쓰지 않는다.
 */
export function Overall({ appId, linked, strengths, cautions, mine }: { appId: number; linked: boolean; strengths: Strength[]; cautions: Caution[]; mine: AspectId[] }) {
  const pos = strengths.map((s) => toItem(s.aspect_id, s.positive_count, s.evaluated_count, s.summary))
  const neg = cautions.map((c) => toItem(c.aspect_id, c.negative_count, c.evaluated_count, c.summary))
  const warningText = [...pos, ...neg]
    .flatMap((item) => (item.unknown ? [`모르는 요소 id ${item.id}`] : item.problem ? [`${item.id}: ${item.problem}`] : []))
    .join(' / ')

  useEffect(() => {
    if (warningText) console.warn(`[장점·주의 표시 제외] ${warningText}`)
  }, [warningText])

  return (
    <div className="ovwrap">
      <h2>이 게임 전체로 보면</h2>
      <p className="muted ovlead">내가 고른 기준과 상관없이, 리뷰 전체에서 가장 좋게 평가받은 요소와 가장 많이 지적받은 요소예요.</p>
      <div className="ovgrid">
        <OverallColumn appId={appId} linked={linked} tone="pos" title="좋게 평가받은 요소" items={pos} mine={mine} />
        <OverallColumn appId={appId} linked={linked} tone="neg" title="많이 지적받은 요소" items={neg} mine={mine} />
      </div>
      {/* 명세 v0.3.2 3-2절: 서버가 고르는 기준이 게임마다 다르다(표본의 5%, 최소 10건). 숫자 없이 적는다(2026-12-14 서현 결정, 이전 "평가 30건 이상인 요소 중에서 골랐어요.") */}
      <p className="muted ovbasis">평가가 충분한 요소 중에서 골랐어요.</p>
      {linked && (
        <Link className="linkbtn ovmore" to={`/games/${appId}/proscons`}>
          장단점 전체 보기 →
        </Link>
      )}
    </div>
  )
}

interface OverallItem {
  id: string
  /** 화면이 모르는 요소 id(목록에서 뺀다) */
  unknown: boolean
  /** 건수가 맞지 않으면 그 이유(건수 대신 안내를 보인다) */
  problem: string | null
  count: number
  evaluated: number
  summary: string | null
}

function toItem(id: string, count: number, evaluated: number, summary: string | null): OverallItem {
  return { id, unknown: !isAspectId(id), problem: sideCountProblem(count, evaluated), count, evaluated, summary }
}

const UNAVAILABLE = '현재 평가 정보를 표시할 수 없어요.'

function OverallColumn({ appId, linked, tone, title, items, mine }: { appId: number; linked: boolean; tone: 'pos' | 'neg'; title: string; items: OverallItem[]; mine: AspectId[] }) {
  const side = tone === 'pos' ? '긍정' : '부정'
  const shown = items.filter((item) => !item.unknown)
  return (
    <div className={`ovcol ${tone}`}>
      <h3>{title}</h3>
      {items.length === 0 && <p className="muted ovempty">여기에 해당하는 요소가 없어요.</p>}
      {/* 받은 요소가 있는데 모두 모르는 id면 '없다'고 하지 않는다(2단계 보완 H) */}
      {items.length > 0 && shown.length === 0 && <p className="muted ovempty">{UNAVAILABLE}</p>}
      {shown.map((item) => {
        const id = item.id as AspectId
        const aspect = ASPECTS[id]
        // 서버는 표본의 5%(최소 10건) 이상만 고르지만(명세 v0.3.2 3-2절), 그래도 10건 미만이면 비율 대신 건수만 적는다(명세 1-5절)
        const enough = tierOf(item.evaluated) === 'enough'
        const percent = ratePercent(item.count, item.evaluated)
        const body = (
          <>
            <span className="cic">
              <Icon name={aspect.icon} className="ic" />
            </span>
            <span className="ovname">
              {aspect.name}
              {mine.includes(id) && (
                <span className="star" title="내가 고른 요소">
                  ★<span className="sr-only">내가 고른 요소</span>
                </span>
              )}
            </span>
            {item.problem ? (
              <span className="ovbad">{UNAVAILABLE}</span>
            ) : (
              <>
                <span className="ovrate">
                  {enough && percent !== null ? `${side} ${percent}%` : side}
                  <small>{rateLabel(item.count, item.evaluated, 'count') ?? '평가 없음'}</small>
                </span>
                {item.summary && <span className="ovsum">{item.summary}</span>}
              </>
            )}
          </>
        )
        return linked ? (
          <Link key={id} className="ovit" to={`/games/${appId}/aspects?aspect=${id}`}>
            {body}
          </Link>
        ) : (
          <div key={id} className="ovit">
            {body}
          </div>
        )
      })}
    </div>
  )
}
