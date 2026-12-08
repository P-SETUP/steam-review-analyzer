import type { ReactNode } from 'react'

/** 로딩·없음·조회 실패처럼 본문 대신 보여 주는 안내. */
export function StatusMessage({ title, detail, children }: { title: string; detail?: string; children?: ReactNode }) {
  return (
    <section className="status" role="status">
      <h1>{title}</h1>
      {detail && <p>{detail}</p>}
      {children}
    </section>
  )
}
