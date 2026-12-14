import type { KeyboardEvent } from 'react'
import type { AnalysisBin, AspectBinCounts, BinId } from '../../api/types'
import { MIN_EVALUATED } from '../../constants/thresholds'
import { BIN_ROLES, binName, binRate, type BinRate } from '../../lib/playtime'

const W = 600
// 축 글자가 세 줄(구간 이름, 시간 범위, 평가 건수)이라 272에서 늘렸다(상세 분석 보완 2)
const H = 292
const XS = [110, 300, 490]
const y = (value: number) => 190 - value * 1.5

interface Props {
  name: string
  bins: AnalysisBin[]
  /** 구간 순서로 맞춘 이 요소의 건수. 건수가 맞지 않는 구간은 null */
  counts: (AspectBinCounts | null)[]
  rates: (BinRate | null)[]
  openBin: BinId | null
  onBin: (id: BinId) => void
}

/**
 * 고른 구간의 상세 값을 그래프 밖 글자로 적는다(7단계 보완). 390px에서는 그래프 글자가 작아져도 이 줄은 본문 크기로 읽힌다.
 * 상세 분석 보완 2(2026-12-13 FE 담당자): 첫 줄에 구간 이름과 정확한 시간 범위, 둘째 줄에 분모(평가 건수)를 한 번만 적고
 * 긍정·부정은 비율(건수), 보통은 건수. 평가 10건 미만이면 비율 없이 건수만
 */
export function BinReadout({ role, bin, counts }: { role: string; bin: AnalysisBin; counts: AspectBinCounts | null }) {
  const rate = counts ? binRate(counts) : null
  const n = (value: number) => value.toLocaleString('ko-KR')
  return (
    <p className="binreadout" aria-live="polite">
      <span className="brhead">
        <b>{role}</b>
        {` · ${binName(bin)}`}
      </span>
      {!counts || !rate ? (
        <span className="brbody muted">정보 없음</span>
      ) : rate.positive === null || rate.negative === null ? (
        <span className="brbody">
          {`평가 ${n(counts.evaluated_count)}건 · 긍정 ${n(counts.positive_count)}건 · 부정 ${n(counts.negative_count)}건 · 보통 ${n(counts.neutral_count)}건`}
          <small className="muted">{`${MIN_EVALUATED}건 미만이라 비율을 표시하지 않았어요`}</small>
        </span>
      ) : (
        // 가운뎃점은 따로 둔다: 390px에서는 점을 숨기고 항목 단위로 줄을 바꾼다(줄 끝에 점만 남지 않게, app.css)
        <span className="brbody">
          <span className="brn">{`평가 ${n(counts.evaluated_count)}건`}</span>
          <span className="brsep"> · </span>
          <span className="pos">
            긍정 <strong>{`${rate.positive}%`}</strong>
            {`(${n(counts.positive_count)}건)`}
          </span>
          <span className="brsep"> · </span>
          <span className="neg">
            부정 <strong>{`${rate.negative}%`}</strong>
            {`(${n(counts.negative_count)}건)`}
          </span>
          <span className="brsep"> · </span>
          <span>{`보통 ${n(counts.neutral_count)}건`}</span>
        </span>
      )}
    </p>
  )
}

/** 긴 구간 이름('26시간 11분~49시간 8분')은 '~' 뒤에서 두 줄로 나눈다. 구간 사이가 190px이라 한 줄이면 옆 글자와 겹친다 */
function labelLines(label: string): string[] {
  const cut = label.indexOf('~')
  return cut > 0 && label.length > 9 ? [label.slice(0, cut + 1), label.slice(cut + 1)] : [label]
}

/**
 * 구간별 긍정·부정 비율 그래프(v3 663~673행, 설계서 4-8절 (라)).
 * - 평가 10건 이상인 구간만 점과 %를 그린다. 10건 미만이면 아래에 "평가 N건"만(v3의 속이 빈 점은 쓰지 않는다).
 * - 점이 있는 이웃 구간끼리만 잇는다. 가운데 점이 없으면 첫·끝 구간을 잇지 않는다.
 * - 긍정은 동그라미, 부정은 네모: 색만으로 구분하지 않는다.
 * - 아래 구간 이름은 단추다(평가가 있는 구간만). 누르면 그 구간의 리뷰를 옆에서 본다.
 * - 축 첫 줄은 '짧은·중간·긴 구간', 그 아래에 시간 범위와 평가 건수(상세 분석 보완 2). 390px에서는 시간 범위 줄을 숨긴다(app.css)
 */
export function TrendChart({ name, bins, counts, rates, openBin, onBin }: Props) {
  const names = bins.map(binName)
  const positive = rates.map((rate) => rate?.positive ?? null)
  const negative = rates.map((rate) => rate?.negative ?? null)
  const described = bins
    .map((_, index) => {
      const item = counts[index]
      const rate = rates[index]
      const label = `${BIN_ROLES[index]} ${names[index]}`
      if (!item) return `${label} 정보 없음`
      if (!rate || rate.positive === null) return `${label} 평가 ${item.evaluated_count}건(10건 미만이라 비율 없음)`
      return `${label} 평가 ${item.evaluated_count}건, 긍정 ${item.positive_count}건(${rate.positive}%), 부정 ${item.negative_count}건(${rate.negative}%)`
    })
    .join(' / ')

  const series: ['pos' | 'neg', (number | null)[], (number | null)[]][] = [
    ['pos', positive, negative],
    ['neg', negative, positive],
  ]

  return (
    <svg className="lc" viewBox={`0 0 ${W} ${H}`} role="group" aria-label={`${name} 플레이타임 구간별 긍정·부정 비율. ${described}`}>
      {[0, 50, 100].map((grid) => (
        <g key={grid}>
          <line className={grid === 0 ? 'ax' : 'gr'} x1={60} y1={y(grid)} x2={W - 40} y2={y(grid)} />
          <text className="yl" x={50} y={y(grid) + 5}>
            {grid}%
          </text>
        </g>
      ))}
      {series.map(([kind, values]) =>
        values.slice(0, -1).map((value, index) => {
          const next = values[index + 1]
          if (value === null || next === null) return null
          return <line key={`${kind}${index}`} className={`ln ${kind}`} x1={XS[index]} y1={y(value)} x2={XS[index + 1]} y2={y(next)} />
        }),
      )}
      {series.map(([kind, values, other]) =>
        values.map((value, index) => {
          if (value === null) return null
          const py = y(value)
          const otherValue = other[index]
          const above = otherValue === null || value > otherValue || (value === otherValue && kind === 'pos') || py > 160
          // 점의 상세 정보: 그쪽 건수 / 전체 평가 건수(분모)와 비율(7단계 보완)
          const item = counts[index]
          const count = kind === 'pos' ? item?.positive_count : item?.negative_count
          const tip = `${names[index]} · ${kind === 'pos' ? '긍정' : '부정'} ${(count ?? 0).toLocaleString('ko-KR')}건 / 평가 ${(item?.evaluated_count ?? 0).toLocaleString('ko-KR')}건 (${value}%)`
          return (
            <g key={`${kind}${index}`}>
              {kind === 'pos' ? (
                <circle className="pt pos" cx={XS[index]} cy={py} r={6.5}>
                  <title>{tip}</title>
                </circle>
              ) : (
                <rect className="pt neg" x={XS[index] - 6} y={py - 6} width={12} height={12} rx={2}>
                  <title>{tip}</title>
                </rect>
              )}
              {/* 글자와 점 사이는 em으로 준다: 데스크톱(13px)은 전과 같은 위 13·아래 23(10+1em), 390px에서 글자를 키우면 간격도 같이 커진다.
                  아래쪽을 1.77em으로 하면 390px에서 20%대 글자가 구간 이름에 닿아, 고정 10에 1em만 더한다 */}
              <text className={`pv ${kind}`} x={XS[index]} y={above ? py : py + 10} dy={above ? '-1em' : '1em'}>
                {value}%
              </text>
            </g>
          )
        }),
      )}
      {bins.map((bin, index) => {
        const item = counts[index]
        const evaluated = item?.evaluated_count ?? 0
        const clickable = bin.review_count > 0 && evaluated > 0
        const lines = labelLines(names[index])
        const open = openBin === bin.bin_id
        const press = () => onBin(bin.bin_id)
        const onKeyDown = (event: KeyboardEvent<SVGGElement>) => {
          if (event.key !== 'Enter' && event.key !== ' ') return
          event.preventDefault()
          press()
        }
        return (
          <g
            key={bin.bin_id}
            className={clickable ? (open ? 'binhit on' : 'binhit') : 'binhit none'}
            data-bin-id={bin.bin_id}
            role={clickable ? 'button' : undefined}
            tabIndex={clickable ? 0 : undefined}
            aria-pressed={clickable ? open : undefined}
            aria-label={clickable ? `${BIN_ROLES[index]} ${names[index]} 평가 ${evaluated}건 리뷰 보기` : undefined}
            onClick={clickable ? press : undefined}
            onKeyDown={clickable ? onKeyDown : undefined}
          >
            <rect x={XS[index] - 88} y={198} width={176} height={88} rx={8} />
            {/* 한 <text> 안에 줄마다 tspan을 두고 간격을 em으로 준다: 시간 범위가 두 줄이거나 390px에서 숨겨져도 건수 줄이 따라 움직인다.
                첫 줄은 데스크톱 15px에서 218. 390px(22px)에서는 조금 더 내려가 왼쪽 '0%' 눈금과 낮은 % 글자에 닿지 않는다 */}
            <text className="xl" x={XS[index]} y={198} dy="1.33em">
              <tspan className="xrole">{BIN_ROLES[index]}</tspan>
              {lines.map((line, row) => (
                <tspan className="xr" key={row} x={XS[index]} dy={row === 0 ? '1.5em' : '1.2em'}>
                  {line}
                </tspan>
              ))}
              <tspan className="xn" x={XS[index]} dy="1.55em">
                {item ? `평가 ${evaluated.toLocaleString('ko-KR')}건${clickable ? ' ›' : ''}` : '정보 없음'}
              </tspan>
            </text>
          </g>
        )
      })}
    </svg>
  )
}
