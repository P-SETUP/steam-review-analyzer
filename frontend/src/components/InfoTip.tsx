import { useState, type ReactNode } from 'react'

interface Props {
  level: 2 | 3
  title: ReactNode
  /** 'i' 단추의 이름(화면 낭독기용) */
  label: string
  /** 설명 글의 id(단추가 aria-controls로 가리킨다) */
  id: string
  children: ReactNode
}

/**
 * 제목 옆 'i' 단추와 설명 글(상세 분석 세 곳, v3 475행). v3는 마우스를 올리면 떠 있는 풍선으로 보였지만,
 * 터치와 키보드에서도 같게 보이도록 누르면 제목 아래에 설명 글을 펴고 다시 누르면 접는다(FE 결정, 설계서 4-8절)
 */
export function InfoTip({ level, title, label, id, children }: Props) {
  const [open, setOpen] = useState(false)
  const Heading = level === 2 ? 'h2' : 'h3'
  return (
    <>
      <Heading>
        {title}
        <button type="button" className="infobtn" aria-label={label} aria-expanded={open} aria-controls={id} onClick={() => setOpen((value) => !value)}>
          i
        </button>
      </Heading>
      <p className="muted infonote" id={id} hidden={!open}>
        {children}
      </p>
    </>
  )
}
