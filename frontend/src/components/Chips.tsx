import type { ReactNode } from 'react'
import { Icon, type IconName } from './Icon'

export interface ChipOption<T extends string> {
  id: T
  label: string
  icon?: IconName
  /** 내가 고른 요소처럼 눈에 띄게 보일 단추(v3의 minebtn) */
  highlight?: boolean
  title?: string
  /** 단추 옆에 작게 적는 건수(리뷰 거르기 칩). 없으면 적지 않는다 */
  count?: number
}

interface Props<T extends string> {
  options: ChipOption<T>[]
  selected: T
  onSelect: (id: T) => void
  /** 묶음 이름(화면 낭독기용) */
  label: string
  /** 스타일이 id로 걸린 곳이 있어 받는다(v3의 #attributes) */
  id?: string
  /** 단추 뒤에 붙일 것(예: 전체 보기 단추) */
  children?: ReactNode
}

/** 하나를 고르는 단추 묶음. 고른 단추는 aria-pressed로 알린다 */
export function Chips<T extends string>({ options, selected, onSelect, label, id, children }: Props<T>) {
  return (
    <div className="chips" id={id} role="group" aria-label={label}>
      {options.map((option) => {
        const active = option.id === selected
        const className = [active ? 'active' : '', option.highlight ? 'minebtn' : ''].filter(Boolean).join(' ')
        return (
          <button type="button" key={option.id} className={className || undefined} aria-pressed={active} title={option.title} onClick={() => onSelect(option.id)}>
            {option.icon && (
              <span className="cic">
                <Icon name={option.icon} className="ic" />
              </span>
            )}
            {option.label}
            {option.count !== undefined && <> <small>{option.count.toLocaleString('ko-KR')}</small></>}
          </button>
        )
      })}
      {children}
    </div>
  )
}
