// 요소별 평가의 '추천한 사람도…' 문장에 쓸 건수(계산 층). 화면 모양은 모른다.
// 건수는 서버가 센 값을 쓴다: /reviews를 recommended=true(또는 false)로 불렀을 때의 counts.sentiment (명세 3-4절).
// 보일지 정하는 기준은 화면 기준(v3)의 예시 값이다(TENTATIVE.cross). 팀이 정한 값이 아니다.

import type { ReviewCounts } from '../api/types'
import { TENTATIVE } from '../constants/thresholds'

type SentimentCounts = ReviewCounts['sentiment']

export interface CrossSide {
  /** 그 묶음의 이 요소 평가 건수(긍정 + 보통 + 부정. 기타는 넣지 않는다) */
  total: number
  /** 반대 평가 건수: 추천한 사람 쪽은 부정, 비추천한 사람 쪽은 긍정 */
  count: number
  show: boolean
}

export interface Cross {
  recommended: CrossSide
  notRecommended: CrossSide
}

function side(counts: SentimentCounts, count: number): CrossSide {
  const total = counts.positive + counts.neutral + counts.negative
  const { min, rate } = TENTATIVE.cross
  return { total, count, show: total >= min && count > 0 && count >= total * rate }
}

/** recommended: 게임을 추천한 리뷰의 감성별 건수, notRecommended: 비추천한 리뷰의 감성별 건수 */
export function crossOf(recommended: SentimentCounts, notRecommended: SentimentCounts): Cross {
  return { recommended: side(recommended, recommended.negative), notRecommended: side(notRecommended, notRecommended.positive) }
}
