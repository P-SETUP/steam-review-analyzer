import { formatScore } from '../lib/format'
import type { RankInfo } from '../lib/recommendList'

/**
 * '추천 N위'(또는 '순위 없음')와 '추천 점수 N점'. 추천 목록 카드와 게임 요약 위쪽이 같은 글자·같은 마크업을 쓰게 한 곳에 둔다.
 * 순위와 점수는 서버 값 그대로다(명세 3-1절). 점수가 없으면 점수는 적지 않는다.
 * showScore=false면 순위만 적는다(게임 요약 제목 옆, 2026-12-13 FE 담당자 결정). 추천 목록 카드는 기본값대로 점수도 적는다.
 */
export function RankScore({ rank, score, showScore = true }: RankInfo & { showScore?: boolean }) {
  return (
    <>
      <span className={rank !== null ? 'rrank' : 'rrank none'}>{rank !== null ? `추천 ${rank}위` : '순위 없음'}</span>
      {showScore && score !== null && (
        <span className="rscore">
          추천 점수 <b>{formatScore(score)}</b>점
        </span>
      )}
    </>
  )
}
