import type { ReviewQuery } from '../../api/client'

// 리뷰 전체보기의 거르기와 정렬(화면 상태). 서버에 보낼 값으로 바꾸는 일은 AllReviews가 한다.

export type ReviewSort = NonNullable<ReviewQuery['sort']>
export type SentimentFilter = 'all' | 'positive' | 'negative' | 'neutral'
export type RecommendedFilter = 'all' | 'recommended' | 'not_recommended'

export interface ReviewFilters {
  sentiment: SentimentFilter
  recommended: RecommendedFilter
  sort: ReviewSort
}

/** 처음 값: 거르지 않음, 도움된 순 */
export const DEFAULT_FILTERS: ReviewFilters = { sentiment: 'all', recommended: 'all', sort: 'helpful' }
