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

/**
 * 화면의 한 영역 안에서만 보이는 안내(불러오는 중, 오류, 빈 결과). 화면 제목(h1)은 그대로 두고 그 영역만 바꾼다.
 * loading이면 0.2초 늦게 나타나 짧은 요청에서 깜박이지 않는다(설계서 4-9절).
 */
export function AreaMessage({ title, detail, loading = false, children }: { title: string; detail?: string; loading?: boolean; children?: ReactNode }) {
  return (
    <div className={loading ? 'areamsg loading' : 'areamsg'} role="status">
      <p className="amtitle">{title}</p>
      {detail && <p className="amdetail">{detail}</p>}
      {children}
    </div>
  )
}
