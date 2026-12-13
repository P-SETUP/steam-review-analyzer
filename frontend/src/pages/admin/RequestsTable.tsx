import type { RequestStatus, UpdateRequestItem } from '../../api/types'
import { adminTime, pageCount, pageRangeText, REQUEST_STATUS_LABEL, requesterText } from '../../lib/admin'

const HEADS = ['게임명', '요청 시각', '요청자', '처리 상태'] as const

/** 처리 상태 표시. 접수는 색 없음, 처리 중은 파랑, 완료는 초록(v22와 같은 구분) */
export function RequestBadge({ status }: { status: RequestStatus }) {
  const tone = status === 'done' ? ' ok' : status === 'progress' ? ' progress' : ''
  return <span className={`astate${tone}`}>{REQUEST_STATUS_LABEL[status]}</span>
}

/**
 * 사용자 업데이트 요청 표(v22 '사용자 업데이트 요청'). 서버가 최신 요청부터 주므로 다시 정렬하지 않는다.
 * 처리 상태를 바꾸는 칸은 없다: 상태 변경 API(PATCH, P1)가 아직 없다(2026-12-13 FE 담당자 결정: 보기만).
 */
export function RequestsTable({ items, busy, mine }: { items: UpdateRequestItem[]; busy: boolean; mine: ReadonlySet<string> }) {
  return (
    <table className="admintable" aria-busy={busy || undefined}>
      <thead>
        <tr>
          {HEADS.map((head) => (
            <th scope="col" key={head}>
              {head}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {items.length === 0 && (
          <tr>
            <td colSpan={HEADS.length} className="aempty">
              조건에 맞는 요청이 없어요.
            </td>
          </tr>
        )}
        {items.map((item) => {
          const own = mine.has(item.request_id)
          return (
            <tr data-request={item.request_id} key={item.request_id} className={own ? 'mine' : undefined}>
              <td className="aname" data-label="게임명">
                {item.name_ko}
                <small>App ID {item.app_id}</small>
              </td>
              <td className="atime" data-label="요청 시각">
                {adminTime(item.requested_at)}
              </td>
              <td data-label="요청자">{requesterText(item.requester_type, own)}</td>
              <td data-label="처리 상태">
                <RequestBadge status={item.status} />
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

/** 쪽 넘기기. 한 쪽에 다 들어가면 범위 글자만 보이고 단추는 그리지 않는다 */
export function RequestsPager({
  total,
  page,
  pageSize,
  shown,
  onPage,
}: {
  total: number
  page: number
  pageSize: number
  shown: number
  onPage: (page: number) => void
}) {
  const pages = pageCount(total, pageSize)
  const range = <p className="muted arange">{pageRangeText(total, page, pageSize, shown)}</p>
  if (pages <= 1 && page <= 1) return range
  return (
    <div className="apagerow">
      {range}
      <nav className="apager" aria-label="요청 목록 쪽">
        <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          이전
        </button>
        <span>
          {page} / {pages}쪽
        </span>
        <button type="button" disabled={page >= pages} onClick={() => onPage(page + 1)}>
          다음
        </button>
      </nav>
    </div>
  )
}
