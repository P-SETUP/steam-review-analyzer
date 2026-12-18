import { useState } from 'react'
import type { AspectId } from '../../constants/aspects'
import type { BinId, Sentiment } from '../../api/types'
import { SENTIMENT_LABEL } from './labels'
import { ReviewCard } from './ReviewCard'
import { useReviews } from './useReviews'

const SENTIMENTS: Sentiment[] = ['positive', 'neutral', 'negative']
const NO_EVIDENCE: string[] = []
const PAGE_SIZE = 3

/** 'all'은 감성 조건 없이 조회한다(긍정·보통·부정 전체. info는 서버가 뺀다) */
export type SentimentFilter = Sentiment | 'all'
const FILTER_LABEL: Record<SentimentFilter, string> = { all: '전체', ...SENTIMENT_LABEL }

interface Props {
  appId: number
  aspectId: AspectId
  initialSentiment: SentimentFilter
  /** 플레이타임 구간(상세 분석용)과 입문 범위(입문 가이드용). 둘을 같이 쓰면 서버가 422를 준다 */
  binIds?: BinId[]
  maxPlaytimeExclusive?: 120
  /** '전체' 필터를 함께 보여 준다 */
  showAll?: boolean
  /** 같은 범위의 감성별 평가 건수. 주면 필터에 건수를 붙이고 0건인 감성은 고를 수 없게 한다 */
  counts?: Record<Sentiment, number>
  /** 부모가 감성 선택을 함께 쓸 때(입문 가이드의 막대 조각) 넘긴다. 넘기면 initialSentiment 대신 이 값을 따른다 */
  sentiment?: SentimentFilter
  onSentimentChange?: (value: SentimentFilter) => void
  /** 근거 문장 강조 켜고 끄기(상세 분석). onHighlightChange를 주면 체크 상자를 보여 준다 */
  highlight?: boolean
  onHighlightChange?: (value: boolean) => void
  /** 리뷰가 속한 구간의 이름. 여러 구간을 합쳐 볼 때 카드에 적는다 */
  binName?: (binId: BinId | null) => string | undefined
  /** 감성을 처음 값으로 고정하고 필터를 숨긴다(주요 불만의 부정 리뷰) */
  lockSentiment?: boolean
}

/**
 * 속성별 근거 리뷰 목록: 감성 필터 + 3건씩 페이지.
 * 속성이나 범위가 바뀌면 부모가 key를 바꿔 다시 만들고, 그때 감성·페이지가 처음으로 돌아간다.
 */
export function ReviewList({ appId, aspectId, initialSentiment, binIds, maxPlaytimeExclusive, showAll, counts, lockSentiment, highlight = true, onHighlightChange, binName, ...controlled }: Props) {
  const [ownSentiment, setOwnSentiment] = useState<SentimentFilter>(initialSentiment)
  const sentiment = controlled.sentiment ?? ownSentiment
  const setSentiment = (value: SentimentFilter) => {
    setOwnSentiment(value)
    controlled.onSentimentChange?.(value)
  }
  // 페이지는 감성별로 기억하지 않는다. 감성이 바뀌면(부모가 바꾼 경우 포함) 1페이지부터 다시 본다
  const [paging, setPaging] = useState({ sentiment, page: 1 })
  // 렌더링 중에 바로 맞춘다. 다른 감성에 다녀와도 이전 페이지가 되살아나지 않는다
  if (paging.sentiment !== sentiment) setPaging({ sentiment, page: 1 })
  const page = paging.sentiment === sentiment ? paging.page : 1
  const setPage = (next: number) => setPaging({ sentiment, page: next })
  const filters: SentimentFilter[] = showAll ? ['all', ...SENTIMENTS] : SENTIMENTS
  const countOf = (value: SentimentFilter) =>
    counts === undefined ? null : value === 'all' ? counts.positive + counts.neutral + counts.negative : counts[value]
  const { state, retry } = useReviews(appId, {
    aspectId,
    sentiment: sentiment === 'all' ? undefined : sentiment,
    binIds,
    maxPlaytimeExclusive,
    page,
    pageSize: PAGE_SIZE,
  })

  const total = state.status === 'ready' ? state.data.total : null
  const pageCount = total === null ? null : Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div className="review-list">
      {!lockSentiment && (
        <div className="sentiment-filter" role="group" aria-label="리뷰 감성 선택">
          {filters.map((value) => {
            const count = countOf(value)
            return (
              <button
                key={value}
                type="button"
                className={`chip ${value}`}
                aria-pressed={sentiment === value}
                disabled={count === 0 && sentiment !== value}
                onClick={() => setSentiment(value)}
              >
                {value !== 'all' && <i aria-hidden="true" />}
                {FILTER_LABEL[value]}
                {count !== null && <span className="chip-count">{count.toLocaleString('ko-KR')}</span>}
              </button>
            )
          })}
        </div>
      )}

      {onHighlightChange && (
        <label className="highlight-toggle">
          <input type="checkbox" checked={highlight} onChange={(event) => onHighlightChange(event.target.checked)} /> 분석 근거 문장 강조
        </label>
      )}

      <div className="review-list-body" aria-live="polite" aria-busy={state.status === 'loading'}>
        {state.status === 'loading' && <p className="list-note">리뷰를 불러오는 중이에요.</p>}

        {state.status === 'error' && (
          <div className="list-note">
            <p>리뷰를 불러오지 못했어요.</p>
            <p>{state.message}</p>
            {state.retryable && (
              <button type="button" className="btn-outline" onClick={retry}>
                다시 시도
              </button>
            )}
          </div>
        )}

        {state.status === 'ready' && state.data.total === 0 && (
          <p className="list-note">이 조건에 해당하는 {sentiment === 'all' ? '' : `${FILTER_LABEL[sentiment]} `}리뷰가 0건이에요.</p>
        )}

        {state.status === 'ready' && state.data.total > 0 && (
          <>
            <p className="list-count">
              {FILTER_LABEL[sentiment]} 리뷰 {state.data.total.toLocaleString('ko-KR')}건 · 도움됨 많은 순
            </p>
            {state.data.items.length === 0 && <p className="list-note">이 페이지에는 리뷰가 없어요.</p>}
            {state.data.items.map((item) => (
              <ReviewCard
                key={`${item.review_id}:${item.aspect_id}`}
                text={item.text}
                evidence={highlight ? item.evidence : NO_EVIDENCE}
                binName={binName?.(item.bin_id)}
                sentiment={item.sentiment}
                playtimeMinutes={item.playtime_at_review_minutes}
                helpfulVotes={item.helpful_votes}
                steamRecommended={item.steam_recommended}
                createdAt={item.created_at}
              />
            ))}
          </>
        )}
      </div>

      {pageCount !== null && total !== null && total > 0 && (
        <nav className="pager" aria-label="리뷰 페이지 이동">
          <button type="button" className="btn-outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            이전 리뷰
          </button>
          <span>
            리뷰 {page} / {pageCount} 페이지
          </span>
          <button type="button" className="btn-outline" disabled={page >= pageCount} onClick={() => setPage(page + 1)}>
            다음 리뷰
          </button>
        </nav>
      )}
    </div>
  )
}
