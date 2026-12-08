import type { Sentiment } from '../../api/types'
import type { Counts } from '../../lib/analysisBins'
import { ratePercent } from '../../lib/rates'
import { SENTIMENT_LABEL } from '../reviews/labels'
import { SENTIMENTS } from './criteria'

export function Legend() {
  return (
    <div className="legend" aria-hidden="true">
      {SENTIMENTS.map((sentiment) => (
        <span key={sentiment}>
          <i className={`dot ${sentiment}`} />
          {SENTIMENT_LABEL[sentiment]}
        </span>
      ))}
    </div>
  )
}

/** 여러 선택지 중 하나를 고르는 단추 묶음(그래프 유형) */
export function Switch<T extends string>({ label, options, value, onChange }: { label: string; options: [T, string][]; value: T; onChange: (value: T) => void }) {
  return (
    <div className="an-switch" role="group" aria-label={label}>
      {options.map(([key, name]) => (
        <button key={key} type="button" aria-pressed={key === value} onClick={() => onChange(key)}>
          {name}
        </button>
      ))}
    </div>
  )
}

export function SortSelect<T extends string>({ label, options, value, onChange }: { label: string; options: [T, string][]; value: T; onChange: (value: T) => void }) {
  return (
    <label className="an-sort">
      정렬
      <select aria-label={label} value={value} onChange={(event) => onChange(event.target.value as T)}>
        {options.map(([key, name]) => (
          <option key={key} value={key}>
            {name}
          </option>
        ))}
      </select>
    </label>
  )
}

/** 감성별 비율과 건수를 글자로 적는다. 평가 0건이면 비율을 적지 않는다 */
export function Breakdown({ counts }: { counts: Counts }) {
  return (
    <div className="an-breakdown">
      {SENTIMENTS.map((sentiment) => {
        const percent = ratePercent(counts[sentiment], counts.evaluated)
        return (
          <span key={sentiment}>
            <i className={`dot ${sentiment}`} aria-hidden="true" />
            {SENTIMENT_LABEL[sentiment]} {percent === null ? '평가 없음' : `${percent}% · ${counts[sentiment].toLocaleString('ko-KR')}건`}
          </span>
        )
      })}
    </div>
  )
}

interface StackBarProps {
  counts: Counts
  /** 조각에 적는 값: 비율 또는 건수 */
  mode?: 'percent' | 'count'
  /** 막대 전체 길이의 기준 건수(평가 건수 보기). 없으면 꽉 채운다 */
  scaleMax?: number
  /** 주면 조각이 단추가 된다 */
  onPick?: (sentiment: Sentiment) => void
  pressed?: Sentiment | null
  name: string
}

/** 긍정·보통·부정 누적 막대. 조각 너비는 건수 비례다 */
export function StackBar({ counts, mode = 'percent', scaleMax, onPick, pressed = null, name }: StackBarProps) {
  if (counts.evaluated === 0) return null
  const width = scaleMax ? `${(counts.evaluated / scaleMax) * 100}%` : undefined
  // 조각이 좁으면 글자를 빼고, 값은 이름표로만 알린다
  const base = mode === 'count' && scaleMax ? scaleMax : counts.evaluated
  const bar = (
    <div className="an-bar" style={{ width }} role={onPick ? 'group' : 'img'} aria-label={onPick ? `${name} 감성 분포` : describe(name, counts)}>
      {SENTIMENTS.map((sentiment) => {
        const count = counts[sentiment]
        if (count === 0) return null
        const percent = ratePercent(count, counts.evaluated)
        const text = count / base >= 0.1 ? (mode === 'count' ? `${count.toLocaleString('ko-KR')}건` : `${percent}%`) : ''
        const style = { flexGrow: count }
        return onPick ? (
          <button
            key={sentiment}
            type="button"
            className={`an-segment ${sentiment}`}
            style={style}
            aria-pressed={pressed === sentiment}
            aria-label={`${SENTIMENT_LABEL[sentiment]} ${percent}% ${count.toLocaleString('ko-KR')}건 리뷰 보기`}
            title={`${SENTIMENT_LABEL[sentiment]} ${percent}% · ${count.toLocaleString('ko-KR')}건`}
            onClick={() => onPick(sentiment)}
          >
            {text}
          </button>
        ) : (
          <span key={sentiment} className={`an-segment ${sentiment}`} style={style}>
            {text}
          </span>
        )
      })}
    </div>
  )
  return scaleMax ? <div className="an-bar-track">{bar}</div> : bar
}

function describe(name: string, counts: Counts): string {
  const parts = SENTIMENTS.map((sentiment) => `${SENTIMENT_LABEL[sentiment]} ${ratePercent(counts[sentiment], counts.evaluated)}%`)
  return `${name} ${parts.join(', ')}, 평가 ${counts.evaluated.toLocaleString('ko-KR')}건`
}

/** 감성마다 따로 그린 막대 세 줄(공통 축 0~100%) */
export function IndividualBars({ counts, onPick, pressed = null }: { counts: Counts; onPick: (sentiment: Sentiment) => void; pressed?: Sentiment | null }) {
  return (
    <div className="an-individual">
      {SENTIMENTS.map((sentiment) => {
        const count = counts[sentiment]
        const percent = ratePercent(count, counts.evaluated)
        return (
          <div key={sentiment} className="an-ind-row">
            <span>{SENTIMENT_LABEL[sentiment]}</span>
            <div className="an-ind-track">
              {count > 0 && (
                <button
                  type="button"
                  className={`an-segment ${sentiment}`}
                  style={{ width: `${(count / counts.evaluated) * 100}%` }}
                  aria-pressed={pressed === sentiment}
                  aria-label={`${SENTIMENT_LABEL[sentiment]} ${percent}% ${count.toLocaleString('ko-KR')}건 리뷰 보기`}
                  onClick={() => onPick(sentiment)}
                />
              )}
            </div>
            <span className="an-ind-value">{percent}%</span>
          </div>
        )
      })}
      <p className="an-axis">총 {counts.evaluated.toLocaleString('ko-KR')}건 · 공통 축 0–100%</p>
    </div>
  )
}

export function PreferencePrompt({ onOpen, text }: { onOpen: () => void; text: string }) {
  return (
    <div className="notice an-prompt">
      <p>{text}</p>
      <button type="button" className="btn-outline" onClick={onOpen}>
        선호도 조사
      </button>
    </div>
  )
}
