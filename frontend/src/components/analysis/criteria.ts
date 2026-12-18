import type { Sentiment } from '../../api/types'
import type { AspectId } from '../../constants/aspects'
import type { Preferences } from '../../lib/preferences'

export const SENTIMENTS: Sentiment[] = ['positive', 'neutral', 'negative']

/** 선호도에서 고른 속성 넷. 선호는 긍정률, 비선호는 부정률을 본다 */
export interface Criterion {
  id: AspectId
  liked: boolean
  rank: number
}

export function toCriteria(preferences: Preferences | null): Criterion[] {
  if (!preferences) return []
  return [
    ...preferences.positive.map((id, index) => ({ id, liked: true, rank: index + 1 })),
    ...preferences.negative.map((id, index) => ({ id, liked: false, rank: index + 1 })),
  ]
}
