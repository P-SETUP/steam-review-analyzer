import type { KeyboardEvent } from 'react'
import type { Sentiment } from '../../api/types'
import { exactRate, type AspectSeries, type BinInfo } from '../../lib/analysisBins'
import { ratePercent } from '../../lib/rates'
import { SENTIMENT_LABEL } from '../reviews/labels'
import { SENTIMENTS } from './criteria'

const GRID = [0, 25, 50, 75, 100]

/** SVG 안의 단추: Enter와 Space로도 누른다 */
function onKey(action: () => void) {
  return (event: KeyboardEvent<SVGGElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      action()
    }
  }
}

interface LineChartProps {
  name: string
  series: AspectSeries
  bins: BinInfo[]
  tone: Sentiment
  /** 작게 그리고 누를 수 없게 한다(추가 평가 특징 목록) */
  mini?: boolean
  selectedBin?: number | null
  onPick?: (bin: number) => void
}

/** 한 감성의 구간별 비율 꺾은선. 평가 0건인 구간은 점을 찍지 않고 선도 잇지 않는다 */
export function LineChart({ name, series, bins, tone, mini = false, selectedBin = null, onPick }: LineChartProps) {
  const width = mini ? 260 : 420
  const height = mini ? 100 : 176
  // 첫 점의 값 표시가 세로축 눈금 글자와 겹치지 않게 축과 첫 점 사이를 띄운다
  const axisX = 40
  const left = mini ? 26 : 72
  const step = (width - left - (mini ? 26 : 30)) / (bins.length - 1)
  const top = mini ? 22 : 30
  const bottom = mini ? 72 : 130
  const x = (index: number) => left + index * step
  const y = (value: number) => bottom - (value / 100) * (bottom - top)
  const values = series.bins.map((counts) => exactRate(counts, tone))
  const shown = series.bins.map((counts) => ratePercent(counts[tone], counts.evaluated))
  const toneName = SENTIMENT_LABEL[tone]
  const summary = `${name} 구간별 ${toneName}률: ${bins.map((bin, index) => `${bin.name} ${shown[index] === null ? '평가 없음' : `${shown[index]}%`}`).join(', ')}`

  return (
    <svg className={`an-chart${mini ? ' mini' : ''}`} viewBox={`0 0 ${width} ${height}`} role={onPick ? 'group' : 'img'} aria-label={summary}>
      {(mini ? [0, 50, 100] : GRID).map((value) => (
        <g key={value}>
          <line className="grid" x1={mini ? left - 8 : axisX + 6} x2={x(bins.length - 1) + 10} y1={y(value)} y2={y(value)} />
          {!mini && (
            <text className="axis" x={axisX} y={y(value) + 4} textAnchor="end">
              {value}%
            </text>
          )}
        </g>
      ))}
      {values.slice(1).map((value, index) => {
        const previous = values[index]
        if (value === null || previous === null) return null
        return <line key={index} className={`series ${tone}`} x1={x(index)} y1={y(previous)} x2={x(index + 1)} y2={y(value)} />
      })}
      {bins.map((bin, index) => {
        const value = values[index]
        const selected = selectedBin === index
        const label = (
          <text className="axis" x={x(index)} y={height - 8} textAnchor="middle">
            {bin.name}
          </text>
        )
        if (value === null) {
          return (
            <g key={bin.id}>
              <text className="axis" x={x(index)} y={y(50)} textAnchor="middle">
                평가 없음
              </text>
              {label}
            </g>
          )
        }
        const point = (
          <>
            <circle className={`point ${tone}${selected ? ' selected' : ''}`} cx={x(index)} cy={y(value)} r={selected ? 6.5 : mini ? 3.5 : 5} />
            <text className={`value ${tone}`} x={x(index)} y={y(value) - (mini ? 8 : 12)} textAnchor="middle">
              {shown[index]}%
            </text>
          </>
        )
        if (!onPick) {
          return (
            <g key={bin.id}>
              {point}
              {label}
            </g>
          )
        }
        const pick = () => onPick(index)
        return (
          <g key={bin.id}>
            <g
              className="pick"
              role="button"
              tabIndex={0}
              aria-pressed={selected}
              aria-label={`${name} ${bin.name} ${toneName}률 ${shown[index]}% 관련 리뷰 보기`}
              onClick={pick}
              onKeyDown={onKey(pick)}
            >
              <circle className="hit" cx={x(index)} cy={y(value)} r={20} />
              {point}
            </g>
            {label}
          </g>
        )
      })}
    </svg>
  )
}

interface StackChartProps {
  name: string
  series: AspectSeries
  bins: BinInfo[]
  selected?: { bin: number; sentiment: Sentiment | 'all' } | null
  onPick: (bin: number, sentiment: Sentiment) => void
}

/** 구간별 긍정·보통·부정 구성(세로 누적 막대). 조각을 누르면 그 구간·감성의 리뷰를 본다 */
export function StackChart({ name, series, bins, selected = null, onPick }: StackChartProps) {
  const width = 420
  const height = 176
  const axisX = 40
  const left = 84
  const step = (width - left - 36) / (bins.length - 1)
  const top = 30
  const bottom = 130
  const scale = (bottom - top) / 100
  const barWidth = 50
  return (
    <svg className="an-chart" viewBox={`0 0 ${width} ${height}`} role="group" aria-label={`${name} 구간별 감성 구성`}>
      {GRID.map((value) => (
        <g key={value}>
          <line className="grid" x1={axisX + 6} x2={left + step * (bins.length - 1) + 30} y1={bottom - value * scale} y2={bottom - value * scale} />
          <text className="axis" x={axisX} y={bottom - value * scale + 4} textAnchor="end">
            {value}%
          </text>
        </g>
      ))}
      {bins.map((bin, index) => {
        const counts = series.bins[index]
        const center = left + index * step
        let run = 0
        return (
          <g key={bin.id}>
            {counts.evaluated === 0 ? (
              <text className="axis" x={center} y={bottom - 44} textAnchor="middle">
                평가 없음
              </text>
            ) : (
              SENTIMENTS.map((sentiment) => {
                const count = counts[sentiment]
                if (count === 0) return null
                const share = (count * 100) / counts.evaluated
                const yTop = bottom - (run + share) * scale
                run += share
                const percent = ratePercent(count, counts.evaluated)
                const pick = () => onPick(index, sentiment)
                return (
                  <g
                    key={sentiment}
                    className="pick"
                    role="button"
                    tabIndex={0}
                    aria-pressed={selected?.bin === index && selected.sentiment === sentiment}
                    aria-label={`${bin.name} ${SENTIMENT_LABEL[sentiment]} ${percent}% ${count.toLocaleString('ko-KR')}건 리뷰 보기`}
                    onClick={pick}
                    onKeyDown={onKey(pick)}
                  >
                    <rect className={`stack ${sentiment}`} x={center - barWidth / 2} y={yTop} width={barWidth} height={share * scale} />
                    {share >= 15 && (
                      <text className="stack-label" x={center} y={yTop + (share * scale) / 2 + 4} textAnchor="middle">
                        {percent}%
                      </text>
                    )}
                  </g>
                )
              })
            )}
            <text className="axis" x={center} y={height - 8} textAnchor="middle">
              {bin.name}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

/** 긍정·보통·부정 세 선을 한 그래프에. 지금 보고 있는 구간을 바탕색으로 표시한다 */
export function TripleChart({ name, series, bins, bin }: { name: string; series: AspectSeries; bins: BinInfo[]; bin: number }) {
  const width = 500
  const height = 204
  const left = 52
  const step = (width - left - 40) / (bins.length - 1)
  const x = (index: number) => left + index * step
  const y = (value: number) => 158 - value * 1.3
  const summary = `${name} 구간별 감성 비율. ${bins
    .map((info, index) => {
      const counts = series.bins[index]
      if (counts.evaluated === 0) return `${info.name} 평가 없음`
      return `${info.name} ${SENTIMENTS.map((sentiment) => `${SENTIMENT_LABEL[sentiment]} ${ratePercent(counts[sentiment], counts.evaluated)}%`).join(' ')}`
    })
    .join(', ')}`
  return (
    <svg className="an-chart triple" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={summary}>
      {GRID.map((value) => (
        <g key={value}>
          <line className="grid" x1={left - 10} x2={x(bins.length - 1) + 24} y1={y(value)} y2={y(value)} />
          <text className="axis" x={left - 15} y={y(value) + 4} textAnchor="end">
            {value}%
          </text>
        </g>
      ))}
      <rect className="band" x={x(bin) - 26} y={y(100) - 10} width={52} height={y(0) - y(100) + 16} rx={6} />
      {SENTIMENTS.map((sentiment) => {
        const values = series.bins.map((counts) => exactRate(counts, sentiment))
        return (
          <g key={sentiment}>
            {values.slice(1).map((value, index) => {
              const previous = values[index]
              if (value === null || previous === null) return null
              return <line key={index} className={`series ${sentiment}`} x1={x(index)} y1={y(previous)} x2={x(index + 1)} y2={y(value)} />
            })}
            {values.map((value, index) =>
              value === null ? null : (
                <circle key={index} className={`point ${sentiment}`} cx={x(index)} cy={y(value)} r={4.5}>
                  <title>{`${bins[index].name} ${SENTIMENT_LABEL[sentiment]} ${ratePercent(series.bins[index][sentiment], series.bins[index].evaluated)}% · ${series.bins[index][sentiment].toLocaleString('ko-KR')}건`}</title>
                </circle>
              ),
            )}
          </g>
        )
      })}
      {bins.map((info, index) => (
        <text key={info.id} className="axis" x={x(index)} y={height - 10} textAnchor="middle">
          {info.name}
        </text>
      ))}
    </svg>
  )
}
