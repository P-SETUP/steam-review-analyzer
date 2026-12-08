import { Icon } from '../Icon'
import { formatDate, formatPlaytime } from '../../lib/format'
import { SENTIMENT_LABEL } from './labels'
import { ReviewText, type Tone } from './ReviewText'

interface Props {
  text: string
  evidence: string[]
  sentiment: Tone
  playtimeMinutes: number
  helpfulVotes: number
  /** 아래 둘은 응답에 있을 때만 넘긴다. 없으면 표시하지 않는다 */
  steamRecommended?: boolean
  createdAt?: string
  /** 플레이타임 구간 이름(상세 분석에서 여러 구간을 합쳐 볼 때) */
  binName?: string
}

/** 근거 리뷰 한 건. 리뷰 목록과 대표 리뷰가 같이 쓴다. */
export function ReviewCard(props: Props) {
  return (
    <article className="evidence-card">
      <div className={`evidence-label ${props.sentiment}`}>{SENTIMENT_LABEL[props.sentiment]} 평가 · 분석 근거</div>
      <ReviewText text={props.text} evidence={props.evidence} tone={props.sentiment} />
      <div className="review-meta">
        <span>
          <Icon name="clock" />
          작성 당시 {formatPlaytime(props.playtimeMinutes)} 플레이
          {props.binName !== undefined && ` · ${props.binName}`}
        </span>
        <span>
          <Icon name="like" />
          도움됨 {props.helpfulVotes.toLocaleString('ko-KR')}
        </span>
        {props.steamRecommended !== undefined && (
          <span>Steam {props.steamRecommended ? '추천' : '비추천'}</span>
        )}
        {props.createdAt !== undefined && <span>{formatDate(props.createdAt)} 작성</span>}
      </div>
    </article>
  )
}
