import { useState } from 'react'
import type { AnalysisAspect, AnalysisBin, AspectBinCounts } from '../../api/types'
import { Icon } from '../../components/Icon'
import { ASPECTS, type AspectId } from '../../constants/aspects'
import { formatCount } from '../../lib/format'
import { BIN_ROLES, binName, shareOf, shareStep } from '../../lib/playtime'

const ALL_IDS = Object.keys(ASPECTS) as AspectId[]
const LEGEND = ['10% 미만', '10%대', '20%대', '30%대', '40% 이상']

export type BinCountsByAspect = Partial<Record<AspectId, (AspectBinCounts | null)[]>>

interface Props {
  aspects: AnalysisAspect[]
  bins: AnalysisBin[]
  /** 요소마다 구간 순서로 맞춘 건수(lib/playtime의 aspectBinsOf). 건수가 맞지 않는 구간은 null */
  binCounts: BinCountsByAspect
  mine: AspectId[]
  selected: AspectId
  onSelect: (id: AspectId) => void
}

/**
 * 구간별 언급 비율 표(v3 644~649행). 칸 = 구간의 요소 평가 건수 ÷ 구간 리뷰 수(명세 1-6절 '제안'). 긍정률이 아니다.
 * 내가 고른 요소를 먼저 보이고 '전체 요소 보기'로 15개를 편다. 줄을 누르면 아래 그래프가 그 요소로 바뀐다.
 * 숫자를 함께 적어 색만으로 구분하지 않는다.
 */
export function ShareTable({ aspects, bins, binCounts, mine, selected, onSelect }: Props) {
  const [opened, setOpened] = useState(false)
  const hasMine = mine.length > 0
  const expanded = !hasMine || opened
  const ids = expanded ? [...mine, ...ALL_IDS.filter((id) => !mine.includes(id))] : mine
  const names = bins.map(binName)

  return (
    <>
      {/* 분모를 기본 화면에 한 번 밝힌다(7단계 보완). 그래프의 비율과 분모가 달라 앞 구절만 다르게 적는다(보완 2) */}
      <p className="muted ratiobasis">각 구간의 리뷰 중 그 요소를 평가한 리뷰의 비율이에요.</p>
      <div className="sharelegend" role="img" aria-label="색이 밝을수록 언급 비율이 높아요. 10%p씩 다섯 단계">
        <span>언급 적음</span>
        {LEGEND.map((text, index) => (
          <i key={text} className={`s${index}`} title={text} />
        ))}
        <span>많음 (10%p씩, 예시 기준)</span>
      </div>
      <div className="sharewrap">
        <table className="share" aria-label="플레이타임 구간별 요소 언급 비율">
          <thead>
            <tr>
              <th scope="col">요소</th>
              {bins.map((bin, index) => (
                <th scope="col" key={bin.bin_id}>
                  {/* 그래프 축과 같은 이름을 시간 범위 위에 둔다(보완 2). 390px 그래프 축에는 시간 범위가 없다 */}
                  <b className="binrole">{BIN_ROLES[index]}</b>
                  {names[index]}
                  <small>리뷰 {formatCount(bin.review_count)}</small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ids.map((id) => {
              const meta = ASPECTS[id]
              const isSelected = id === selected
              const list = aspects.some((item) => item.aspect_id === id) ? binCounts[id] : undefined
              return (
                // 줄 어디를 눌러도 고르게 한다(마우스). 키보드와 화면 낭독기는 이름 칸의 단추를 쓴다
                <tr key={id} className={isSelected ? 'srow sel' : 'srow'} onClick={() => onSelect(id)}>
                  <td className="sname">
                    <button type="button" aria-pressed={isSelected} onClick={(event) => (event.stopPropagation(), onSelect(id))}>
                      <span className="aicon">
                        <Icon name={meta.icon} className="ic" />
                      </span>
                      {meta.name}
                    </button>
                    {mine.includes(id) && <span className="minetag">내가 고른 요소</span>}
                  </td>
                  {bins.map((bin, index) => {
                    const counts = list?.[index] ?? null
                    const share = counts ? shareOf(counts, bin) : null
                    if (counts === null || share === null) {
                      return (
                        <td key={bin.bin_id} className="scell none" title={`${meta.name} · ${names[index]} · 정보 없음`}>
                          —
                        </td>
                      )
                    }
                    return (
                      <td key={bin.bin_id} className={`scell s${shareStep(share)}`} title={`${meta.name} · ${names[index]} · 언급 ${share}% (평가 ${counts.evaluated_count.toLocaleString('ko-KR')}건)`}>
                        <b>{share}%</b>
                        <small>{formatCount(counts.evaluated_count)}</small>
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {hasMine && (
        <div className="tablefoot">
          <span className="muted">{expanded ? `전체 요소 ${ALL_IDS.length}개 · 내가 고른 요소 먼저` : `내가 고른 요소 ${mine.length}개`}</span>
          <button type="button" aria-expanded={expanded} onClick={() => setOpened((value) => !value)}>
            {expanded ? '내 요소만 보기' : '전체 요소 보기'}
          </button>
        </div>
      )}
    </>
  )
}
