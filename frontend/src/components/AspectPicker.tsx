import { useState } from 'react'
import { ASPECTS, type AspectId } from '../constants/aspects'
import { Chips } from './Chips'

// 명세 v0.3 1-3절 순서의 15개
const ALL_IDS = Object.keys(ASPECTS) as AspectId[]

interface Props {
  /** 내가 고른 요소(선호 1·2, 비선호 1·2 순서). 선호도가 없으면 빈 목록 */
  mine: AspectId[]
  selected: AspectId
  onSelect: (id: AspectId) => void
}

/**
 * 요소 고르기(요소별 평가, 상세 분석). 내가 고른 요소를 먼저 보이고 '전체 요소 보기'로 15개를 편다(v3 620행).
 * - 고른 요소가 내 요소가 아니면 처음부터 펼친다.
 * - 접을 때 고른 요소가 내 요소가 아니면 내 1순위로 바꾼다.
 * - 선호도가 없으면 늘 15개 전부(접는 단추 없음).
 */
export function AspectPicker({ mine, selected, onSelect }: Props) {
  const [opened, setOpened] = useState(false)
  const hasMine = mine.length > 0
  const expanded = !hasMine || opened || !mine.includes(selected)
  const ids = expanded ? [...mine, ...ALL_IDS.filter((id) => !mine.includes(id))] : mine
  const options = ids.map((id) => ({
    id,
    label: ASPECTS[id].name,
    icon: ASPECTS[id].icon,
    highlight: mine.includes(id),
    title: mine.includes(id) ? '내가 고른 요소' : undefined,
  }))
  return (
    <Chips options={options} selected={selected} onSelect={onSelect} label="요소 고르기" id="attributes">
      {hasMine && (
        <button
          type="button"
          className="toggleattrs"
          aria-expanded={expanded}
          onClick={() => {
            if (!expanded) {
              setOpened(true)
              return
            }
            setOpened(false)
            if (!mine.includes(selected)) onSelect(mine[0])
          }}
        >
          {expanded ? '내 요소만 보기' : '전체 요소 보기'}
        </button>
      )}
    </Chips>
  )
}
