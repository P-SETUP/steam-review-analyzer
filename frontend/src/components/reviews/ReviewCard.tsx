import { useMemo, useState } from 'react'
import type { Evidence, ReviewSentiment } from '../../api/types'
import { formatDate, formatPlaytime } from '../../lib/format'
import { parseSteamMarkup, toPlainText } from '../../lib/steamMarkup'
import { SENTIMENT_LABEL } from './labels'
import { ReviewText, type ToneLabelInput } from './ReviewText'

/** 리뷰 카드가 쓰는 값. /reviews의 항목과 /situations의 리뷰가 모두 이 모양을 가진다 */
export interface CardReview {
  text: string
  evidence: Evidence[]
  steam_recommended: boolean
  playtime_at_review_minutes: number | null
  created_at: string
  helpful_votes: number
}

interface Props {
  review: CardReview
  /** 이 요소를 어떻게 평가했는지. 주면 감성 표시를 달고 근거 구절을 그 색으로 칠한다 */
  tone?: ReviewSentiment
  /** 고른 구절(고른 구절의 원문에서만 쓴다) */
  picked?: Evidence | 'all'
  /** 구절마다 색이 다를 때(상황별 리뷰). 주면 evidence 대신 이것으로 칠한다 */
  labels?: ToneLabelInput[]
  /** 환불 배지(상황별 리뷰, 명세 608행) */
  refundBadge?: boolean
  /**
   * 요소 단추로 이 리뷰에 이동한 번호. 값이 있으면 펼친 채로 그리고, 값이 바뀔 때마다 다시 편다(구절이 접혀 가려지지 않게).
   * 카드를 새로 만들지 않으므로 펼친 스포일러는 그대로 남는다
   */
  expandSignal?: number
}

/** 마크업을 뺀 글자가 이보다 길면 접는다(v3 583행) */
const CLAMP_OVER = 260

// 화면 기준(v3)의 클래스 이름: 감성 표시는 pos·neg·neu. 기타(info)는 보통과 같은 색으로 보인다(설계서 4-8절 (마))
const TAG_CLASS: Record<ReviewSentiment, string> = { positive: 'pos', negative: 'neg', neutral: 'neu', info: 'neu' }

// 엄지 아이콘(v3 581행)
const THUMB = {
  up: 'M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3',
  down: 'M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3zm7-13h2.67A2.31 2.31 0 0 1 22 4v7a2.31 2.31 0 0 1-2.33 2H17',
}

/**
 * 리뷰 한 건(v3 582~585행): 추천 여부 · 감성 / 본문 / 작성 당시 시간 · 도움됨 · 날짜.
 * 업데이트 이전·이후 표시는 넣지 않았다(보이는 기준이 협의 중, 정해야할것 98번).
 * 긴 리뷰는 접어 두고 '전문 보기'로 편다. 접힘은 화면 동작이라 글자를 자르지 않고 CSS로 가린다.
 */
export function ReviewCard({ review, tone, picked, labels, refundBadge = false, expandSignal }: Props) {
  const [expanded, setExpanded] = useState(expandSignal !== undefined)
  // 이동 번호가 새로 오면 그리는 중에 펼친다(React 문서의 '이전 값과 비교해 상태 바꾸기')
  const [seenSignal, setSeenSignal] = useState(expandSignal)
  if (expandSignal !== seenSignal) {
    setSeenSignal(expandSignal)
    if (expandSignal !== undefined) setExpanded(true)
  }
  const long = useMemo(() => toPlainText(parseSteamMarkup(review.text)).length > CLAMP_OVER, [review.text])
  const recommended = review.steam_recommended
  const playtime = review.playtime_at_review_minutes
  return (
    <article className="review">
      <p className="rtags">
        <span className={recommended ? 'rec up' : 'rec down'}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={recommended ? THUMB.up : THUMB.down} />
          </svg>
          {recommended ? '추천' : '비추천'}
        </span>
        {tone && <span className={`stag ${TAG_CLASS[tone]}`}>{SENTIMENT_LABEL[tone]}</span>}
        {refundBadge && <span className="stag refund">환불</span>}
      </p>
      <ReviewText text={review.text} evidence={review.evidence} labels={labels} tone={tone ?? 'neutral'} picked={picked} className={long && !expanded ? 'reviewtext clamped' : 'reviewtext'} />
      {long && (
        <button type="button" className="expandreview" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>
          {expanded ? '접기' : '전문 보기'}
        </button>
      )}
      <p className="muted">
        {playtime === null ? '플레이 시간 정보 없음' : `작성 당시 ${formatPlaytime(playtime)}`} · 도움됨 {review.helpful_votes.toLocaleString('ko-KR')} · {formatDate(review.created_at)}
      </p>
    </article>
  )
}
