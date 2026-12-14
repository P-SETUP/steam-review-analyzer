import type { ReviewSentiment } from '../../api/types'

export const SENTIMENT_LABEL: Record<ReviewSentiment, string> = { positive: '긍정', neutral: '보통', negative: '부정', info: '정보' }
