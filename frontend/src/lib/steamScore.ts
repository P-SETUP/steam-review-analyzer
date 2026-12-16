// Steam 추천율. 서버가 준 추천 수 ÷ 전체 수(명세 3-2절 384행: "추천율은 FE가 positive_count ÷ total_count로 계산한다").
// Steam 전체 리뷰(리뷰 폭탄 기간 포함) 기준이라 통계 표본의 긍정·부정 비율과 섞지 않는다.

import type { SteamScoreItem } from '../api/types'
import { ratePercent } from './rates'

export interface SteamRate {
  /** 반올림한 추천율(%) */
  percent: number
  /** 기준 리뷰 수 */
  total: number
}

const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0

/** 값이 없거나, 전체가 0건이거나, 건수가 맞지 않으면 null. 틀린 값을 고쳐 쓰지 않는다 */
export function steamRateOf(item: SteamScoreItem | null | undefined): SteamRate | null {
  if (!item) return null
  const { positive_count: positive, total_count: total } = item
  if (!isCount(positive) || !isCount(total) || total === 0 || positive > total) return null
  const percent = ratePercent(positive, total)
  return percent === null ? null : { percent, total }
}
