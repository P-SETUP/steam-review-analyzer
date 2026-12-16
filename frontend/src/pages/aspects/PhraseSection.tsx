import { useEffect, useMemo, useRef, useState } from 'react'
import type { Evidence, ReviewItem } from '../../api/types'
import { ReviewCard } from '../../components/reviews/ReviewCard'
import { useReviews, type ReviewsState } from '../../components/reviews/useReviews'
import type { AspectId } from '../../constants/aspects'
import { formatPlaytime } from '../../lib/format'
import { collectPhrases, defaultPhrasePick, phraseTextsOf, type PhraseKind } from '../../lib/phrases'
import type { ReviewPlan } from '../../lib/reviewList'

/** 구절을 뽑는 리뷰 수: 그 감성의 리뷰를 도움된 순으로 100건까지 받는다(명세 3-4절, page_size 최대 100) */
const SOURCE_SIZE = 100
/** 처음 보이는 구절 수와 더 보기 한 번에 늘어나는 수(v3 532행) */
const STEP = 5

/** 구절 목록의 한 줄 */
export interface PhraseRow {
  reviewId: string
  /** 화면에 적을 구절. 긍정·부정은 1개, 보통은 그 리뷰의 구절 전부 */
  texts: string[]
  helpful: number
  playtime: number | null
}

interface FullRow extends PhraseRow {
  review: ReviewItem
  /** 원문에서 picked로 표시할 구절. 보통 줄은 구절 전부라 'all' */
  picked: Evidence | 'all'
}

export type ColumnState = { status: 'loading' } | { status: 'error'; message: string; retryable: boolean } | { status: 'ready'; rows: PhraseRow[]; total: number }

// 화면 기준(v3)의 클래스 이름과 말
const KIND = {
  positive: { cls: 'pos', label: '긍정' },
  negative: { cls: 'neg', label: '부정' },
  neutral: { cls: 'neu', label: '보통' },
} as const

/** 받은 리뷰(도움된 순 그대로)에서 구절 줄을 만든다. 고르는 규칙은 lib/phrases(설계서 4-8절 (마)) */
function rowsOf(items: ReviewItem[], kind: PhraseKind): FullRow[] {
  return collectPhrases(items).flatMap((phrase) => {
    const review = items.find((item) => item.review_id === phrase.reviewId)
    if (!review) return []
    const texts = kind === 'neutral' ? phraseTextsOf(review) : [phrase.text]
    return [{ reviewId: phrase.reviewId, texts, helpful: review.helpful_votes, playtime: review.playtime_at_review_minutes, review, picked: kind === 'neutral' ? ('all' as const) : phrase.evidence }]
  })
}

function useColumn(appId: number, aspectId: AspectId, kind: PhraseKind, enabled: boolean) {
  const { state, retry } = useReviews(appId, { aspectId, sentiment: kind, sort: 'helpful', pageSize: SOURCE_SIZE }, enabled)
  const items = state.status === 'ready' ? state.data.items : null
  const rows = useMemo(() => (items ? rowsOf(items, kind) : []), [items, kind])
  return { state, rows, retry }
}

/** 요청 상태 → 구절 칸의 상태. 요청하지 않은 칸(그 감성 0건)은 빈 칸으로 본다 */
function columnState(state: ReviewsState, rows: PhraseRow[]): ColumnState {
  if (state.status === 'loading') return { status: 'loading' }
  if (state.status === 'error') return { status: 'error', message: state.message, retryable: state.retryable }
  if (state.status === 'idle') return { status: 'ready', rows: [], total: 0 }
  return { status: 'ready', rows, total: state.data.total }
}

/**
 * 근거 구절 모음과 고른 구절의 원문(v3 540~543·573~578행). 긍정·부정을 따로 받고, 한쪽이 실패해도 다른 쪽은 그대로 보인다.
 * 보통 구절은 스위치가 켜져 있을 때만 받는다(plan.neutral). 평가 0건인 감성은 요청하지 않는다(plan).
 * 요소가 바뀌면 부모가 이 컴포넌트를 새로 만들므로(key) 고른 구절과 더 보기 개수는 처음으로 돌아간다.
 */
export function PhraseSection({ appId, aspectId, plan }: { appId: number; aspectId: AspectId; plan: ReviewPlan }) {
  const positive = useColumn(appId, aspectId, 'positive', plan.positive)
  const negative = useColumn(appId, aspectId, 'negative', plan.negative)
  const neutral = useColumn(appId, aspectId, 'neutral', plan.neutral)
  const columns = { positive, negative, neutral }
  const [limits, setLimits] = useState<Record<PhraseKind, number>>({ positive: STEP, negative: STEP, neutral: STEP })
  const [userPick, setUserPick] = useState<{ kind: PhraseKind; index: number } | null>(null)
  const reviewRef = useRef<HTMLDivElement>(null)

  // 처음 고른 구절은 긍정·부정 요청이 둘 다 끝난 뒤에 정한다(설계서 4-4절). 실패한 쪽은 구절 0개로 본다
  const settled = positive.state.status !== 'loading' && negative.state.status !== 'loading'
  const pick = userPick ?? (settled ? defaultPhrasePick(positive.rows.length, negative.rows.length) : null)
  const picked = pick ? (columns[pick.kind].rows[pick.index] ?? null) : null
  const failed = positive.state.status === 'error' || negative.state.status === 'error' || neutral.state.status === 'error'

  useEffect(() => {
    // 사용자가 구절을 눌렀을 때만 원문으로 옮긴다. 처음 골라 둔 구절로는 화면을 움직이지 않는다
    if (userPick) reviewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [userPick])

  const column = (kind: PhraseKind) => (
    <PhraseColumn
      kind={kind}
      state={columnState(columns[kind].state, columns[kind].rows)}
      limit={limits[kind]}
      selected={pick?.kind === kind ? pick.index : null}
      onSelect={(index) => setUserPick({ kind, index })}
      onMore={() => setLimits((current) => ({ ...current, [kind]: current[kind] + STEP }))}
      onRetry={columns[kind].retry}
    />
  )

  return (
    <>
      <div className="grid phrasegrid">
        {column('positive')}
        {column('negative')}
      </div>
      {plan.neutral && <div className="neublock">{column('neutral')}</div>}
      <div className="evidence" id="selectedReview" aria-live="polite" ref={reviewRef}>
        {/* 사용자가 직접 고른 구절은 다른 칸이 아직 불러오는 중이어도 바로 원문을 보인다. 처음 골라 두는 구절만 둘 다 끝난 뒤에 정한다 */}
        {pick && picked && (
          <>
            <h3 className={KIND[pick.kind].cls}>고른 구절의 리뷰 원문</h3>
            {/* 다른 구절을 고르면 카드를 새로 만든다(접힘과 스포일러 펼침이 다음 리뷰로 넘어가지 않게) */}
            <ReviewCard key={`${pick.kind}:${picked.reviewId}`} review={picked.review} tone={pick.kind} picked={picked.picked} />
          </>
        )}
        {/* 불러오지 못한 칸이 있으면 '없다'고 하지 않는다(그 칸에 오류와 다시 시도가 보인다) */}
        {settled && !picked && !failed && <p>보여드릴 근거 리뷰가 없어요.</p>}
      </div>
    </>
  )
}

interface ColumnProps {
  kind: PhraseKind
  state: ColumnState
  /** 보이는 구절 수 */
  limit: number
  /** 고른 줄의 번호. 이 칸에서 고른 것이 없으면 null */
  selected: number | null
  onSelect: (index: number) => void
  onMore: () => void
  onRetry: () => void
}

/** 구절 칸 하나(그리기 부분). 불러오는 중과 오류는 이 칸 안에만 보인다(설계서 4-7절 6번) */
export function PhraseColumn({ kind, state, limit, selected, onSelect, onMore, onRetry }: ColumnProps) {
  const { cls, label } = KIND[kind]
  const neutral = kind === 'neutral'
  const title = neutral && state.status === 'ready' ? `보통 · ${state.total.toLocaleString('ko-KR')}건` : label
  return (
    <div>
      <h4 className={neutral ? 'phrasetitle neu' : kind === 'negative' ? 'phrasetitle neg' : 'phrasetitle pos'}>
        <i />
        {title}
      </h4>
      {neutral && <p className="neusub">좋은 점과 아쉬운 점을 함께 말했거나 어느 쪽인지 분명하지 않은 평가예요. 한 리뷰의 근거 구절을 모두 함께 보여줘요.</p>}
      {state.status === 'loading' && <p className="muted">불러오는 중이에요</p>}
      {state.status === 'error' && (
        <>
          <p className="empty">{state.message}</p>
          {state.retryable && (
            <button type="button" className="retry" onClick={onRetry}>
              다시 시도
            </button>
          )}
        </>
      )}
      {state.status === 'ready' && state.rows.length === 0 && (
        // 리뷰는 있는데 보여 줄 구절이 없는 경우(너무 짧거나 스포일러 안)에는 '리뷰가 없다'고 하지 않는다
        <p className="empty">{state.total === 0 ? `이 요소를 ${label}으로 평가한 리뷰가 없어요.` : '보여드릴 근거 구절이 없어요.'}</p>
      )}
      {state.status === 'ready' && state.rows.length > 0 && (
        <>
          <div className="phrases">
            {state.rows.slice(0, limit).map((row, index) => {
              const active = selected === index
              return (
                <button type="button" key={row.reviewId} className={active ? `phrase ${cls} active` : `phrase ${cls}`} aria-pressed={active} onClick={() => onSelect(index)}>
                  <span className="quote">
                    {neutral
                      ? row.texts.map((text, at) => (
                          <span key={at} className="nq">
                            {at > 0 && <span className="nsep">· </span>}“{text}”
                          </span>
                        ))
                      : `“${row.texts[0]}”`}
                  </span>
                  <small>
                    도움됨 {row.helpful.toLocaleString('ko-KR')} · {row.playtime === null ? '플레이 시간 정보 없음' : formatPlaytime(row.playtime)}
                  </small>
                </button>
              )
            })}
          </div>
          {state.rows.length > limit ? (
            <button type="button" className="morephrase" onClick={onMore}>
              구절 더 보기 ({Math.min(limit, state.rows.length)}/{state.rows.length})
            </button>
          ) : (
            <p className="muted phrasecount">{neutral ? `리뷰 ${state.rows.length}건의 구절` : `구절 ${state.rows.length}개`}</p>
          )}
          {state.total > SOURCE_SIZE && <p className="muted phrasecount">도움된 순 {SOURCE_SIZE}건에서 뽑았어요</p>}
        </>
      )}
    </div>
  )
}
