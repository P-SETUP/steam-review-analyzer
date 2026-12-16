import { Fragment } from 'react'
import type { GameUpdateItem, RunResult } from '../../api/types'
import { adminTime, newReviewText, runResultText } from '../../lib/admin'

const HEADS = ['게임명', '최근 수집 성공', '최근 분석 반영', '최근 성공 신규 리뷰', '최근 실행', '미처리 요청', '업데이트 이력'] as const

/** 실행 결과 표시. 실행한 적이 없으면 색 없이 '기록 없음' */
export function RunBadge({ result }: { result: RunResult | null }) {
  const tone = result === 'success' ? ' ok' : result === 'failed' ? ' fail' : ''
  return <span className={`astate${tone}`}>{runResultText(result)}</span>
}

/**
 * 게임별 수집·분석 현황 표(v22 '게임별 업데이트 현황'). 줄 순서는 응답 순서 그대로다.
 * 이력은 v22처럼 그 게임 줄 바로 아래에 편다. 실행마다의 수집 완료·분석 반영 시각은 API에 없어 적지 않는다.
 */
export function GameUpdatesTable({
  items,
  busy,
  expanded,
  onToggle,
}: {
  items: GameUpdateItem[]
  busy: boolean
  expanded: number | null
  onToggle: (appId: number) => void
}) {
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
              조건에 맞는 게임이 없어요.
            </td>
          </tr>
        )}
        {items.map((item) => {
          const open = expanded === item.app_id
          const runsId = `runs-${item.app_id}`
          return (
            <Fragment key={item.app_id}>
              <tr data-app={item.app_id}>
                <td className="aname" data-label="게임명">
                  {item.name_ko}
                  <small>App ID {item.app_id}</small>
                </td>
                <td className="atime" data-label="최근 수집 성공">
                  {adminTime(item.last_collected_at)}
                </td>
                <td className="atime" data-label="최근 분석 반영">
                  {adminTime(item.last_published_at)}
                </td>
                <td data-label="최근 성공 신규 리뷰">{newReviewText(item)}</td>
                <td data-label="최근 실행">
                  <RunBadge result={item.last_run_result} />
                </td>
                <td data-label="미처리 요청">{item.open_request_count}건</td>
                <td data-label="업데이트 이력">
                  {item.recent_runs.length > 0 ? (
                    <button type="button" className="ahist" aria-expanded={open} aria-controls={runsId} onClick={() => onToggle(item.app_id)}>
                      {open ? '이력 닫기' : '이력 보기'}
                    </button>
                  ) : (
                    <span className="muted">기록 없음</span>
                  )}
                </td>
              </tr>
              {open && (
                <tr className="arunsrow" id={runsId}>
                  <td colSpan={HEADS.length}>
                    <div className="aruns">
                      <h3>업데이트 실행 이력 (최근 {item.recent_runs.length}건)</h3>
                      {item.recent_runs.map((run) => (
                        <div className="arun" key={run.run_at}>
                          <div>
                            <small>실행 시각</small>
                            <strong>{adminTime(run.run_at)}</strong>
                          </div>
                          <div>
                            <small>실행 결과</small>
                            <RunBadge result={run.result} />
                            {run.error_summary && <span className="aerr">{run.error_summary}</span>}
                          </div>
                          <div>
                            <small>신규 리뷰</small>
                            <strong>{run.new_review_count.toLocaleString('ko-KR')}건</strong>
                          </div>
                        </div>
                      ))}
                    </div>
                  </td>
                </tr>
              )}
            </Fragment>
          )
        })}
      </tbody>
    </table>
  )
}
