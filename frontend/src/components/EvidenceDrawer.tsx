import { useEffect, useRef, useSyncExternalStore } from 'react'
import type { AnalysisStatus, Caution, Strength } from '../api/types'
import { ASPECTS } from '../constants/aspects'
import { ratePercent } from '../lib/rates'
import { Icon } from './Icon'
import { ReviewCard } from './reviews/ReviewCard'
import { ReviewList } from './reviews/ReviewList'

// index.css에서 서랍이 화면 전체를 덮는 폭과 같은 값이어야 한다
const FULL_SCREEN_QUERY = '(max-width: 640px)'

function subscribeFullScreen(onChange: () => void) {
  const query = window.matchMedia(FULL_SCREEN_QUERY)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

export type HomeItem = { kind: 'strength'; item: Strength } | { kind: 'caution'; item: Caution }

interface Props {
  appId: number
  analysisStatus: AnalysisStatus
  items: HomeItem[]
  activeIndex: number
  /** 이전(-1)·다음(+1) 속성으로 이동 */
  onMove: (step: -1 | 1) => void
  onClose: () => void
}

/** 홈의 장점·주의 항목을 눌렀을 때 열리는 근거 서랍. */
export function EvidenceDrawer({ appId, analysisStatus, items, activeIndex, onMove, onClose }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const drawerRef = useRef<HTMLDivElement>(null)
  // 좁은 화면에서는 서랍이 화면을 다 덮으므로 모달로 다룬다. 넓은 화면에서는 옆 패널이라 본문을 그대로 쓸 수 있다
  const modal = useSyncExternalStore(
    subscribeFullScreen,
    () => window.matchMedia(FULL_SCREEN_QUERY).matches,
    () => false,
  )

  useEffect(() => {
    if (!modal) return
    // 가려진 본문이 뒤에서 스크롤되지 않게 한다
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    // Tab이 가려진 본문으로 나가지 않고 서랍 안에서 돈다
    const onTab = (event: KeyboardEvent) => {
      const drawer = drawerRef.current
      if (event.key !== 'Tab' || !drawer) return
      const focusable = [...drawer.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])')]
      if (focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const current = document.activeElement
      if (!drawer.contains(current)) {
        event.preventDefault()
        first.focus()
      } else if (event.shiftKey && current === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && current === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onTab)
    return () => {
      document.body.style.overflow = previous
      document.removeEventListener('keydown', onTab)
    }
  }, [modal])

  useEffect(() => {
    closeRef.current?.focus()
  }, [])
  useEffect(() => {
    scrollRef.current?.scrollTo(0, 0)
  }, [activeIndex])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // 선호도 조사 같은 모달이 위에 열려 있으면 Esc는 그 모달만 닫는다
      if (event.key === 'Escape' && !document.querySelector('dialog[open]')) onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const active = items[activeIndex]
  const positive = active.kind === 'strength'
  const count = active.kind === 'strength' ? active.item.positive_count : active.item.negative_count
  const { evaluated_count: evaluated, aspect_id: aspectId, summary, representative_review: representative } = active.item
  const percent = ratePercent(count, evaluated)
  const aspect = ASPECTS[aspectId]
  const label = positive ? '긍정' : '부정'
  const tone = positive ? 'positive' : 'negative'

  return (
    <div className="drawer" id="evidence-drawer" role="dialog" aria-modal={modal} aria-label="리뷰 근거" ref={drawerRef}>
      <div className="drawer-head">
        <h2>리뷰 근거</h2>
        <button type="button" className="icon-button" ref={closeRef} onClick={onClose} aria-label="리뷰 근거 닫기">
          <Icon name="x" />
        </button>
      </div>

      <div className="drawer-scroll" ref={scrollRef}>
        <section aria-label={positive ? '장점으로 고른 근거' : '주의사항으로 고른 근거'}>
          <div className="drawer-title">
            <Icon name={aspect.icon} />
            <h3>{aspect.name}</h3>
          </div>
          <p className="drawer-desc">{summary}</p>
          <div className="stat-label">
            {positive ? '주요 장점' : '구매 전 주의사항'}으로 고른 근거 · 이 속성의 {label} 평가 비율
          </div>
          {percent === null ? (
            <div className="stat none">평가 없음</div>
          ) : (
            <>
              <div className={`stat ${tone}`}>{percent}%</div>
              <div className="stat-label">
                {count.toLocaleString('ko-KR')}/{evaluated.toLocaleString('ko-KR')}건 · 세부 문구 자체의 비율이 아님
              </div>
              <div className="track" aria-hidden="true">
                <div className={`fill ${tone}`} style={{ width: `${percent}%` }} />
              </div>
            </>
          )}
        </section>

        {analysisStatus === 'ready' ? (
          <section className="drawer-reviews" aria-label="관련 리뷰">
            <h3>관련 리뷰</h3>
            <p className="drawer-note">
              감성을 바꾸면 아래 목록만 바뀌어요. 위 비율과 건수는 {label} 평가 기준 그대로예요.
            </p>
            <ReviewList
              key={`${appId}:${aspectId}:${active.kind}`}
              appId={appId}
              aspectId={aspectId}
              initialSentiment={tone}
            />
          </section>
        ) : (
          // 전체 집계만 있는 게임: 리뷰 목록 API가 항상 빈 목록을 주므로 부르지 않고, 홈 응답의 대표 리뷰만 보여 준다
          <section className="drawer-reviews" aria-label="대표 리뷰">
            <h3>대표 리뷰</h3>
            <p className="drawer-note">
              이 게임은 전체 집계만 있어서 리뷰 목록은 현재 제공되지 않아요.
            </p>
            {representative ? (
              <ReviewCard
                text={representative.text}
                evidence={representative.evidence}
                sentiment={tone}
                playtimeMinutes={representative.playtime_at_review_minutes}
                helpfulVotes={representative.helpful_votes}
              />
            ) : (
              <p className="list-note">이 항목에는 대표 리뷰가 없어요.</p>
            )}
          </section>
        )}
      </div>

      <nav className="drawer-foot" aria-label="장점·주의 항목 이동">
        <button type="button" className="btn-outline" disabled={activeIndex === 0} onClick={() => onMove(-1)}>
          <Icon name="left" />
          이전 속성
        </button>
        <span>
          속성 {activeIndex + 1} / {items.length}
        </span>
        <button
          type="button"
          className="btn-outline"
          disabled={activeIndex === items.length - 1}
          onClick={() => onMove(1)}
        >
          다음 속성
          <Icon name="right" />
        </button>
      </nav>
    </div>
  )
}
