import { useState } from 'react'
import type { BinId } from '../../api/types'
import { Chips } from '../../components/Chips'
import { ReviewCard } from '../../components/reviews/ReviewCard'
import { useReviewList } from '../../components/reviews/useReviewList'
import type { AspectId } from '../../constants/aspects'
import { canLoadMore, evaluatedTotal, itemKey, type ReviewListState } from '../../lib/reviewList'
import type { SentimentFilter } from '../aspects/reviewFilters'

/** 구간 리뷰 한 페이지(설계서 4-6절 '구간 리뷰': page_size=20) */
const PAGE_SIZE = 20

interface Props {
  appId: number
  aspectId: AspectId
  name: string
  binId: BinId
  binLabel: string
  onClose: () => void
}

/**
 * 구간 리뷰 옆창(v3 676~685행). /reviews에 aspect_id·bin_ids(고른 구간 하나)·sentiment·sort=helpful로 묻는다(명세 3-4절).
 * 감성 거르기는 구간이 바뀌면 '전체'로 돌아간다(부모가 구간마다 새로 만든다, key).
 */
export function BinReviews({ appId, aspectId, name, binId, binLabel, onClose }: Props) {
  const [sentiment, setSentiment] = useState<SentimentFilter>('all')
  const { state, loadMore, retry } = useReviewList(
    appId,
    { aspectId, sentiment: sentiment === 'all' ? undefined : sentiment, sort: 'helpful', binIds: [binId] },
    PAGE_SIZE,
    true,
  )
  return <BinReviewsView binLabel={binLabel} name={name} state={state} sentiment={sentiment} onSentiment={setSentiment} onClose={onClose} onMore={loadMore} onRetry={retry} />
}

interface ViewProps {
  binLabel: string
  name: string
  state: ReviewListState
  sentiment: SentimentFilter
  onSentiment: (next: SentimentFilter) => void
  onClose: () => void
  onMore: () => void
  onRetry: () => void
}

/** 그리기 부분. 칩 옆 숫자와 리뷰 순서는 서버 값 그대로다 */
export function BinReviewsView({ binLabel, name, state, sentiment, onSentiment, onClose, onMore, onRetry }: ViewProps) {
  const counts = state.status === 'ready' ? state.counts : null
  return (
    <div className="sidein">
      <div className="sidehead">
        <div>
          <b>{binLabel}</b>
          <span className="muted" aria-live="polite">
            {counts ? `${name} 평가 ${evaluatedTotal(counts.sentiment).toLocaleString('ko-KR')}건 · 도움된 순` : `${name} · 도움된 순`}
          </span>
        </div>
        <button type="button" className="sideclose" aria-label="리뷰 창 닫기" onClick={onClose}>
          ✕
        </button>
      </div>
      <div className="sidechips">
        <Chips<SentimentFilter>
          label="이 구간 리뷰를 평가로 거르기"
          selected={sentiment}
          onSelect={onSentiment}
          options={[
            { id: 'all', label: '전체', count: counts ? evaluatedTotal(counts.sentiment) : undefined },
            { id: 'positive', label: '긍정', count: counts?.sentiment.positive },
            { id: 'negative', label: '부정', count: counts?.sentiment.negative },
            { id: 'neutral', label: '보통', count: counts?.sentiment.neutral },
          ]}
        />
      </div>
      <div className="sidelist">
        {state.status === 'loading' && <p className="muted">불러오는 중이에요</p>}
        {state.status === 'error' && (
          <>
            <p className="muted">{state.message}</p>
            {state.retryable && (
              <button type="button" className="retry" onClick={onRetry}>
                다시 시도
              </button>
            )}
          </>
        )}
        {state.status === 'ready' && (
          <>
            {state.items.length === 0 ? (
              <p className="empty">이 조건에 맞는 리뷰가 없어요.</p>
            ) : (
              state.items.map((item) => <ReviewCard key={itemKey(item)} review={item} tone={item.sentiment} />)
            )}
            {state.more === 'error' && <p className="muted">{state.moreMessage ?? '리뷰를 더 불러오지 못했어요.'}</p>}
            {(state.more === 'loading' || canLoadMore(state)) && (
              <button type="button" className="morereviews" aria-disabled={state.more === 'loading'} onClick={state.more === 'loading' ? undefined : onMore}>
                {state.more === 'loading' ? '불러오는 중…' : state.more === 'error' ? '리뷰 더 보기 다시 시도' : '리뷰 더 보기'}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  )
}
