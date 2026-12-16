import { useEffect } from 'react'
import type { AspectId } from '../../constants/aspects'
import { useReviews } from '../../components/reviews/useReviews'
import { crossOf, type Cross } from '../../lib/crossLine'

/** '이 리뷰 보기'가 여는 거르기: 추천한 사람의 부정 리뷰, 또는 비추천한 사람의 긍정 리뷰 */
export type CrossTarget = { recommended: 'recommended'; sentiment: 'negative' } | { recommended: 'not_recommended'; sentiment: 'positive' }

/**
 * 추천 여부와 요소 평가를 엇갈려 본 문장(v3 555~558행). 건수는 서버가 센 counts를 쓴다(명세 3-4절):
 * recommended=true·false로 한 번씩, 목록은 필요 없어 page_size=1로 부른다.
 * 덧붙이는 문장이라 불러오는 동안과 실패했을 때는 아무것도 보이지 않는다(실패는 콘솔에만 남긴다).
 */
export function CrossLines({ appId, aspectId, onOpen }: { appId: number; aspectId: AspectId; onOpen: (target: CrossTarget) => void }) {
  const recommended = useReviews(appId, { aspectId, recommended: true, pageSize: 1 })
  const notRecommended = useReviews(appId, { aspectId, recommended: false, pageSize: 1 })
  const failed = recommended.state.status === 'error' || notRecommended.state.status === 'error'

  useEffect(() => {
    if (failed) console.warn(`[추천 여부별 문장] ${aspectId}: 건수를 받지 못해 문장을 보이지 않아요`)
  }, [failed, aspectId])

  if (recommended.state.status !== 'ready' || notRecommended.state.status !== 'ready') return null
  return <CrossLinesView cross={crossOf(recommended.state.data.counts.sentiment, notRecommended.state.data.counts.sentiment)} onOpen={onOpen} />
}

/** 그리기 부분. 기준에 못 미치는 문장은 그리지 않고, 둘 다 없으면 아무것도 그리지 않는다 */
export function CrossLinesView({ cross, onOpen }: { cross: Cross; onOpen: (target: CrossTarget) => void }) {
  const { recommended, notRecommended } = cross
  if (!recommended.show && !notRecommended.show) return null
  return (
    <div className="crossbox">
      {recommended.show && (
        <p className="crossline">
          게임을 <b>추천한 사람</b>도 이 요소 평가 {recommended.total.toLocaleString('ko-KR')}건 중 <b className="neg">{recommended.count.toLocaleString('ko-KR')}건</b>은 아쉽다고 했어요
          <button type="button" className="linkbtn" onClick={() => onOpen({ recommended: 'recommended', sentiment: 'negative' })}>
            이 리뷰 보기 →
          </button>
        </p>
      )}
      {notRecommended.show && (
        <p className="crossline">
          게임을 <b>비추천한 사람</b>도 이 요소 평가 {notRecommended.total.toLocaleString('ko-KR')}건 중 <b className="pos">{notRecommended.count.toLocaleString('ko-KR')}건</b>은 좋게 평가했어요
          <button type="button" className="linkbtn" onClick={() => onOpen({ recommended: 'not_recommended', sentiment: 'positive' })}>
            이 리뷰 보기 →
          </button>
        </p>
      )}
    </div>
  )
}
