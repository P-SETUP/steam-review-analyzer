/** 서버 순위를 화면에 적는 말. 홈 배지와 추천 카드가 같은 말을 쓴다. */
export function rankLabel(rank: number | null): string {
  return rank === null ? '점수 미산정' : `점수 기준 ${rank}위`
}
