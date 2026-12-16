import { Chips } from '../../components/Chips'
import { ReviewCard } from '../../components/reviews/ReviewCard'
import { useReviewList } from '../../components/reviews/useReviewList'
import type { AspectId } from '../../constants/aspects'
import { canLoadMore, evaluatedTotal, itemKey, type ReviewListState } from '../../lib/reviewList'
import type { RecommendedFilter, ReviewFilters, ReviewSort, SentimentFilter } from './reviewFilters'

/** 리뷰 전체보기 한 페이지의 리뷰 수(v3 532행) */
const PAGE_SIZE = 5

export type { ReviewFilters } from './reviewFilters'

const SORT_LABEL: Record<ReviewSort, string> = { helpful: '도움된 순', latest: '최신순' }
const SORTS: ReviewSort[] = ['helpful', 'latest']

interface Props {
  appId: number
  aspectId: AspectId
  name: string
  open: boolean
  filters: ReviewFilters
  onToggle: () => void
  onFilter: (next: ReviewFilters) => void
}

/**
 * 리뷰 전체보기(v3 590~602행). 거르기와 정렬은 서버에 맡긴다(명세 3-4절). 받은 목록을 화면에서 다시 거르거나 정렬하지 않는다.
 * 접혀 있는 동안에는 요청하지 않는다. 조건을 바꾸면 1페이지부터 다시 받는다.
 */
export function AllReviews({ appId, aspectId, name, open, filters, onToggle, onFilter }: Props) {
  const { state, loadMore, retry } = useReviewList(
    appId,
    {
      aspectId,
      // '전체'는 sentiment를 보내지 않는다 = 긍정 + 보통 + 부정(명세 3-4절). 기타는 요청하지 않는다
      sentiment: filters.sentiment === 'all' ? undefined : filters.sentiment,
      recommended: filters.recommended === 'all' ? undefined : filters.recommended === 'recommended',
      sort: filters.sort,
    },
    PAGE_SIZE,
    open,
  )
  return <AllReviewsView name={name} open={open} state={state} filters={filters} onToggle={onToggle} onFilter={onFilter} onMore={loadMore} onRetry={retry} />
}

interface ViewProps {
  name: string
  open: boolean
  state: ReviewListState
  filters: ReviewFilters
  onToggle: () => void
  onFilter: (next: ReviewFilters) => void
  onMore: () => void
  onRetry: () => void
}

/** 그리기 부분. 칩 옆 숫자, 전체 건수, 리뷰 순서는 서버 값 그대로다 */
export function AllReviewsView({ name, open, state, filters, onToggle, onFilter, onMore, onRetry }: ViewProps) {
  // 불러오는 동안에는 숫자를 적지 않는다(이전 조건의 숫자가 남지 않게)
  const counts = state.status === 'ready' ? state.counts : null
  return (
    <div className="allreviews">
      <button type="button" id="toggleAllReviews" aria-expanded={open} aria-controls={open ? 'allReviewBody' : undefined} onClick={onToggle}>
        {name} 리뷰 전체보기 {open ? '▴' : '▾'}
      </button>
      {open && (
        <div id="allReviewBody">
          <div className="rtools">
            <div className="rfilt">
              <div className="frow">
                <span className="flabel">이 요소 평가</span>
                <Chips<SentimentFilter>
                  label="이 요소 평가로 거르기"
                  selected={filters.sentiment}
                  onSelect={(sentiment) => onFilter({ ...filters, sentiment })}
                  options={[
                    { id: 'all', label: '전체', count: counts ? evaluatedTotal(counts.sentiment) : undefined },
                    { id: 'positive', label: '긍정', count: counts?.sentiment.positive },
                    { id: 'negative', label: '부정', count: counts?.sentiment.negative },
                    { id: 'neutral', label: '보통', count: counts?.sentiment.neutral },
                  ]}
                />
              </div>
              <div className="frow">
                <span className="flabel">게임 추천 여부</span>
                <Chips<RecommendedFilter>
                  label="게임 추천 여부로 거르기"
                  selected={filters.recommended}
                  onSelect={(recommended) => onFilter({ ...filters, recommended })}
                  options={[
                    { id: 'all', label: '전체', count: counts ? counts.recommended.recommended + counts.recommended.not_recommended : undefined },
                    { id: 'recommended', label: '추천', count: counts?.recommended.recommended },
                    { id: 'not_recommended', label: '비추천', count: counts?.recommended.not_recommended },
                  ]}
                />
              </div>
            </div>
            <div className="sortseg" role="group" aria-label="정렬">
              {SORTS.map((sort) => (
                <button type="button" key={sort} className={sort === filters.sort ? 'active' : undefined} aria-pressed={sort === filters.sort} onClick={() => onFilter({ ...filters, sort })}>
                  {SORT_LABEL[sort]}
                </button>
              ))}
            </div>
          </div>

          <div aria-live="polite">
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
              <p className="muted">
                리뷰 {state.total.toLocaleString('ko-KR')}건 · {SORT_LABEL[filters.sort]}
              </p>
            )}
          </div>

          {state.status === 'ready' && (
            <>
              <div className="review-list">
                {state.items.length === 0 ? (
                  <p className="empty">이 조건에 맞는 리뷰가 없어요.</p>
                ) : (
                  // key를 항목마다 다르게 준다: 접힘과 스포일러 펼침이 다른 리뷰로 넘어가지 않게
                  state.items.map((item) => <ReviewCard key={itemKey(item)} review={item} tone={item.sentiment} />)
                )}
              </div>
              {state.more === 'error' && <p className="muted">{state.moreMessage ?? '리뷰를 더 불러오지 못했어요.'}</p>}
              {/* 불러오는 동안에도 같은 단추를 그대로 둔다(disabled로 바꾸면 키보드 포커스가 풀린다). 누름은 훅과 reducer가 막는다 */}
              {(state.more === 'loading' || canLoadMore(state)) && (
                <button type="button" className="morereviews" aria-disabled={state.more === 'loading'} onClick={state.more === 'loading' ? undefined : onMore}>
                  {state.more === 'loading' ? '불러오는 중…' : state.more === 'error' ? '리뷰 더 보기 다시 시도' : '리뷰 더 보기'}
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}
