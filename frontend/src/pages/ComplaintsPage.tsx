import { useEffect, useRef, useState } from 'react'
import { fetchComplaints } from '../api/client'
import type { ComplaintItem } from '../api/types'
import { GameSubHero } from '../components/GameSubHero'
import { Icon } from '../components/Icon'
import { ReviewList } from '../components/reviews/ReviewList'
import { ASPECTS, type AspectId } from '../constants/aspects'
import { usableComplaints } from '../lib/complaints'
import { ratePercent } from '../lib/rates'
import { useGameContext } from './gameContext'
import { useResource } from './useResource'

const MAX_RANKS = 5

export function ComplaintsPage() {
  const { game } = useGameContext()
  const { state, retry } = useResource(fetchComplaints, game.app_id)

  return (
    <>
      <GameSubHero
        game={game}
        label="주요 불만"
        title="이 게임, 무엇 때문에 불만일까요?"
        description="이용자들이 부정적으로 평가한 속성과 그 근거가 된 리뷰를 확인해 보세요."
      />
      {(state.status === 'loading' || state.status === 'idle') && (
        <p className="list-note" role="status">
          주요 불만을 불러오는 중이에요.
        </p>
      )}
      {state.status === 'error' && (
        <div className="notice sub-state" role="status">
          <p>주요 불만을 불러오지 못했어요. {state.message}</p>
          {state.retryable && (
            <button type="button" className="btn-outline" onClick={retry}>
              다시 시도
            </button>
          )}
        </div>
      )}
      {state.status === 'ready' &&
        (state.data.top === null ? (
          <p className="notice sub-state">
            {state.data.analysis_status === 'overall_only'
              ? '이 게임은 전체 집계만 있어요. 주요 불만에 필요한 상세 분석 데이터가 현재 제공되지 않아요.'
              : state.data.analysis_status === 'not_analyzed'
                ? '아직 분석 데이터가 없는 게임이에요. 주요 불만은 현재 제공되지 않아요.'
                : '주요 불만 정보를 확인하지 못했어요.'}
          </p>
        ) : (
          <ComplaintBody appId={game.app_id} top={state.data.top} />
        ))}
    </>
  )
}

function ComplaintBody({ appId, top }: { appId: number; top: ComplaintItem[] }) {
  const { items, skipped } = usableComplaints(top)
  const [selectedId, setSelectedId] = useState<AspectId | null>(null)
  const selected = items.find((item) => item.aspect_id === selectedId) ?? null
  const buttons = useRef(new Map<AspectId, HTMLButtonElement>())
  const detailRef = useRef<HTMLDivElement>(null)

  // 좁은 화면에서는 리뷰가 순위 목록 아래에 생긴다. 화면 밖이면 보이는 곳으로 옮긴다
  useEffect(() => {
    const detail = detailRef.current
    if (!selectedId || !detail) return
    if (detail.getBoundingClientRect().top > window.innerHeight * 0.6) detail.scrollIntoView({ block: 'start' })
  }, [selectedId])

  const close = () => {
    // 닫으면 눌렀던 순위로 초점을 돌려준다
    if (selectedId) buttons.current.get(selectedId)?.focus({ preventScroll: true })
    setSelectedId(null)
  }

  return (
    <section className="section">
      <div className={`complaint-layout${selected ? ' selected' : ''}`}>
        <div className="complaint-rank-pane">
          <h2>주요 불만 속성{items.length > 0 && ` TOP ${items.length}`}</h2>
          <p className="sub">
            전체 플레이타임 리뷰 기준 · 부정률이 높은 순(평가 10건 미만 제외, 임시 기준·팀 협의 전) · 순위를 선택하면 그 속성의 부정 평가 리뷰가
            나타나요.
          </p>
          {items.length === 0 ? (
            <p className="notice">
              {skipped > 0 ? '불만 속성 정보를 확인하지 못했어요.' : '순위에 올릴 속성이 없어요. 평가 건수가 기준에 못 미치는 속성은 순위에서 빠져요.'}
            </p>
          ) : (
            <ol className="complaint-ranks">
              {items.map((item) => (
                <li key={item.aspect_id}>
                  <RankButton
                    item={item}
                    pressed={selectedId === item.aspect_id}
                    onClick={() => setSelectedId((current) => (current === item.aspect_id ? null : item.aspect_id))}
                    buttonRef={(element) => {
                      if (element) buttons.current.set(item.aspect_id, element)
                      else buttons.current.delete(item.aspect_id)
                    }}
                  />
                </li>
              ))}
            </ol>
          )}
          {items.length > 0 && items.length < MAX_RANKS && skipped === 0 && (
            <p className="hint">조건에 맞는 속성이 {items.length}개라 {items.length}개만 보여요(최대 {MAX_RANKS}개).</p>
          )}
          {skipped > 0 && items.length > 0 && <p className="hint">확인하지 못한 항목 {skipped}개는 표시하지 않았어요.</p>}
          <p className="sr-only" role="status">
            {selected ? `${ASPECTS[selected.aspect_id].name} 부정 평가 리뷰를 열었어요.` : ''}
          </p>
          <p className="hint">부정률 = 해당 속성의 부정 평가 건수 ÷ 해당 속성의 전체 평가 건수(긍정+보통+부정)</p>
        </div>

        {selected && (
          <div className="complaint-detail-pane" id="complaint-detail" ref={detailRef}>
            <div className="complaint-title-row">
              <h3>
                <Icon name={ASPECTS[selected.aspect_id].icon} />
                {ASPECTS[selected.aspect_id].name} 부정 평가 리뷰
              </h3>
              <button type="button" className="btn-outline" onClick={close}>
                닫기
              </button>
            </div>
            <p className="complaint-note">
              부정 평가 {selected.negative_count.toLocaleString('ko-KR')}건 · 세부 불만 요인 분석은 아직 준비 중이에요. 대신 이 속성을 부정적으로
              평가한 리뷰를 보여 드려요.
            </p>
            <ReviewList
              // 순위를 바꾸면 페이지를 처음부터 다시 본다
              key={selected.aspect_id}
              appId={appId}
              aspectId={selected.aspect_id}
              initialSentiment="negative"
              lockSentiment
            />
          </div>
        )}
      </div>
    </section>
  )
}

function RankButton({
  item,
  pressed,
  onClick,
  buttonRef,
}: {
  item: ComplaintItem
  pressed: boolean
  onClick: () => void
  buttonRef: (element: HTMLButtonElement | null) => void
}) {
  const info = ASPECTS[item.aspect_id]
  const percent = ratePercent(item.negative_count, item.evaluated_count)
  return (
    <button type="button" className="complaint-rank" aria-pressed={pressed} aria-controls={pressed ? 'complaint-detail' : undefined} onClick={onClick} ref={buttonRef}>
      <span className="complaint-number">
        {item.rank}
        <span className="sr-only">위</span>
      </span>
      <span className="complaint-main">
        <span className="complaint-name">
          <Icon name={info.icon} />
          {info.name}
        </span>
        <span className="complaint-track" aria-hidden="true">
          <i style={{ width: `${percent ?? 0}%` }} />
        </span>
        <span className="complaint-counts">
          부정 {item.negative_count.toLocaleString('ko-KR')}/{item.evaluated_count.toLocaleString('ko-KR')}건
        </span>
      </span>
      {percent === null ? <strong className="complaint-rate none">평가 없음</strong> : <strong className="complaint-rate">{percent}%</strong>}
      <Icon name={pressed ? 'down' : 'right'} className="chev" />
    </button>
  )
}
