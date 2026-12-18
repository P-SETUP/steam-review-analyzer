import { useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchBeginnerGuide } from '../api/client'
import type { AnalysisStatus } from '../api/types'
import { BEGINNER_MIN_EVALUATED } from '../constants/beginnerPolicy'
import { buildBeginnerSummary, josa, type SummaryChip } from '../lib/beginnerSummary'
import { formatPlaytime } from '../lib/format'
import { usePreferences } from '../lib/preferences'
import { useResource } from '../pages/useResource'
import { Icon } from './Icon'

interface Props {
  appId: number
  analysisStatus: AnalysisStatus
  onOpenPreferences: () => void
}

/** 게임 홈의 입문 한줄평. 선택한 선호도와 입문 구간(120분 미만) 집계를 비교해 문장 틀로 만든다. */
export function BeginnerSummarySection({ appId, analysisStatus, onOpenPreferences }: Props) {
  const preferences = usePreferences()
  // 선호도가 없거나 상세 분석이 없는 게임은 조회하지 않는다
  const needed = preferences !== null && analysisStatus === 'ready'
  const { state, retry } = useResource(fetchBeginnerGuide, needed ? appId : null)

  return (
    <section className="summary" aria-label="입문 한줄평">
      <div className="summary-top">
        <Icon name="book" />
        입문 한줄평<small>개인 맞춤 분석</small>
      </div>
      {analysisStatus !== 'ready' ? (
        // 선호도를 설정해도 만들 수 없으므로 선호도 안내보다 먼저 알린다
        <p className="summary-note">이 게임은 전체 집계만 있어 입문 한줄평을 만들 수 없어요. 현재 상세 분석 데이터가 제공되지 않아요.</p>
      ) : preferences === null ? (
        <div className="summary-body">
          <p className="summary-note">선호도를 설정하면 내가 고른 속성의 입문 평가를 한 줄로 볼 수 있어요.</p>
          <button type="button" className="btn-outline" onClick={onOpenPreferences}>
            선호도 조사
          </button>
        </div>
      ) : state.status === 'error' ? (
        <div className="summary-body">
          <p className="summary-note">입문 한줄평을 불러오지 못했어요. {state.message}</p>
          {state.retryable && (
            <button type="button" className="btn-outline" onClick={retry}>
              다시 시도
            </button>
          )}
        </div>
      ) : state.status !== 'ready' ? (
        <p className="summary-note">입문 한줄평을 불러오는 중이에요.</p>
      ) : state.data.aspects === null ? (
        <p className="summary-note">입문 구간 분석 정보를 확인하지 못했어요.</p>
      ) : (
        <SummaryContent
          appId={appId}
          summary={buildBeginnerSummary(state.data.aspects, preferences)}
          limitMinutes={state.data.max_playtime_exclusive}
        />
      )}
    </section>
  )
}

function SummaryContent({
  appId,
  summary,
  limitMinutes,
}: {
  appId: number
  summary: ReturnType<typeof buildBeginnerSummary>
  limitMinutes: number
}) {
  return (
    <>
      <p className="summary-line">{summary.line}</p>
      {summary.chips.length > 0 && (
        <div className="summary-chips" role="group" aria-label="선택한 속성의 입문 평가">
          {summary.chips.map((chip) => (
            <Chip key={chip.id} chip={chip} />
          ))}
        </div>
      )}
      {summary.held.length > 0 && (
        <p className="summary-hold">
          {josa(summary.held.join('·'), '은', '는')} 입문 평가가 {BEGINNER_MIN_EVALUATED}건 미만이라 판단을 보류했어요.
        </p>
      )}
      {summary.none.length > 0 && <p className="summary-hold">{josa(summary.none.join('·'), '은', '는')} 입문 구간 평가가 없어요.</p>}
      {summary.unresolved.length > 0 && (
        <p className="summary-hold">{josa(summary.unresolved.join('·'), '은', '는')} 평가 정보를 확인하지 못했어요.</p>
      )}
      <p className="summary-basis">
        리뷰 작성 당시 {formatPlaytime(limitMinutes)} 미만 이용자의 평가와 나의 선호도를 비교한 결과 · 문장 기준값은 임시(팀 협의 전) ·{' '}
        <Link to={`/games/${appId}/beginner-guide`}>입문 가이드 보기</Link>
      </p>
    </>
  )
}

function Chip({ chip }: { chip: SummaryChip }) {
  const [open, setOpen] = useState(false)
  return (
    <button type="button" className={`summary-chip ${chip.kind}`} aria-expanded={open} onClick={() => setOpen((value) => !value)}>
      <i aria-hidden="true" />
      {chip.name} · {chip.label}
      {open && (
        <small>
          {chip.positive ? '긍정률' : '부정률'} {chip.percent}% · {chip.count.toLocaleString('ko-KR')}/{chip.evaluated.toLocaleString('ko-KR')}건
        </small>
      )}
    </button>
  )
}
