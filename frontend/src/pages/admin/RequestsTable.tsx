import type { RequestStatus, UpdateRequestItem } from '../../api/types'
import { adminTime, pageCount, pageRangeText, REQUEST_STATUS_LABEL, requesterText } from '../../lib/admin'

const HEADS = ['게임명', '요청 시각', '요청자', '처리 상태', '상태 변경'] as const
const STATUSES: readonly RequestStatus[] = ['pending', 'progress', 'done']

/** 상태 변경 결과 안내 한 줄. 바꾼 그 줄에만 보인다 */
export interface StatusNote {
  requestId: string
  kind: 'ok' | 'error'
  text: string
}

/** 처리 상태 표시. 접수는 색 없음, 처리 중은 파랑, 완료는 초록(v22와 같은 구분) */
export function RequestBadge({ status }: { status: RequestStatus }) {
  const tone = status === 'done' ? ' ok' : status === 'progress' ? ' progress' : ''
  return <span className={`astate${tone}`}>{REQUEST_STATUS_LABEL[status]}</span>
}

/**
 * 사용자 업데이트 요청 표(v22 '사용자 업데이트 요청'). 서버가 최신 요청부터 주므로 다시 정렬하지 않는다.
 * 2026-12-13에는 보기만 했다. 2026-12-15부터 '상태 변경' 칸에서 바꾼다(experiments/admin-api-spec.md 3절, 세 상태 사이 어느 방향이든).
 * 고르기 칸의 값은 늘 서버가 준 상태다. 고르면 요청만 보내고, 성공 응답이 와야 값과 '처리 상태' 표시가 바뀐다.
 * 하나를 바꾸는 중(saving)이거나 목록을 다시 받는 중(busy)에는 모든 칸을 꺼서 겹쳐 보내지 않는다.
 */
export function RequestsTable({
  items,
  busy,
  mine,
  onStatus,
  saving,
  note,
}: {
  items: UpdateRequestItem[]
  busy: boolean
  mine: ReadonlySet<string>
  onStatus: (item: UpdateRequestItem, status: RequestStatus) => void
  /** 지금 바꾸는 요청 번호 */
  saving: string | null
  note: StatusNote | null
}) {
  const locked = busy || saving !== null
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
              <td className="astatus" data-label="상태 변경">
                <select
                  disabled={locked}
                  value={item.status}
                  aria-label={`${item.name_ko} 요청의 처리 상태 바꾸기`}
                  onChange={(event) => {
                    const next = event.target.value as RequestStatus
                    if (next !== item.status) onStatus(item, next)
                  }}
                >
                  {STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {REQUEST_STATUS_LABEL[status]}
                    </option>
                  ))}
                </select>
                {saving === item.request_id && (
                  <small className="anote" role="status">
                    바꾸는 중…
                  </small>
                )}
                {note?.requestId === item.request_id && saving !== item.request_id && (
                  <small className={note.kind === 'error' ? 'anote err' : 'anote'} role={note.kind === 'error' ? 'alert' : 'status'}>
                    {note.text}
                  </small>
                )}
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
