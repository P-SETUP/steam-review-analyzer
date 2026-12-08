/** 건수 → 비율(%). 평가가 0건이면 null을 돌려준다('평가 없음'은 0%와 다르다). 0.5는 올린다. */
export function ratePercent(count: number, evaluatedCount: number): number | null {
  if (evaluatedCount <= 0) return null
  return Math.floor((count * 200 + evaluatedCount) / (evaluatedCount * 2))
}
