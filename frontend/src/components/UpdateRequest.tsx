import type { RequestStatus } from '../api/types'
import type { ErrorInfo } from '../lib/errorMessage'
import { formatKst } from '../lib/format'
import { requestUpdate, useUpdateRequest } from '../lib/updateRequests'
import { Icon } from './Icon'

const STATUS_LABEL: Record<RequestStatus, string> = { pending: '접수', progress: '처리 중', done: '완료' }

function errorText(error: ErrorInfo): string {
  // 응답을 받지 못했거나 서버가 오류를 냈다고 해서 접수까지 실패했다고 단정하지 않는다.
  // 다시 요청해도 서버가 같은 게임의 미완료 요청을 하나로 유지한다(명세 3-7).
  if (error.kind === 'network' || error.kind === 'server' || error.kind === 'unknown') {
    return `${error.message} 요청이 접수됐는지는 확인하지 못했어요.`
  }
  return error.message
}

/** 분석 업데이트 요청 버튼. 상태는 게임별 공통 기록(lib/updateRequests)에서 읽는다. */
export function UpdateRequest({ appId }: { appId: number }) {
  const state = useUpdateRequest(appId)
  const blocked = state.status === 'error' && !state.error.retryable

  const hintId = `update-hint-${appId}`
  return (
    <div className="update-request">
      <span className="update-feedback" role="status">
        {state.status === 'done' && !state.response.is_duplicate && (
          <>요청이 접수됐어요 · {formatKst(state.response.requested_at)} KST</>
        )}
        {state.status === 'done' && state.response.is_duplicate && (
          // 이 상태는 방금 받은 응답의 값이다. 이후 바뀌어도 화면이 알 방법이 없으므로 '요청 시점'이라고 밝힌다
          <>
            이미 접수된 요청이 있어요 · 요청 시점 상태: {STATUS_LABEL[state.response.status]} (
            {formatKst(state.response.requested_at)} KST 접수)
          </>
        )}
        {state.status === 'error' && <span className="update-error">{errorText(state.error)}</span>}
      </span>
      <span className="sr-only" id={hintId}>
        최신 리뷰 분석이 필요하면 업데이트를 요청할 수 있어요. 요청해도 분석이 바로 실행되지는 않아요.
      </span>
      <button
        type="button"
        className="update-btn"
        aria-describedby={hintId}
        disabled={state.status === 'sending' || state.status === 'done' || blocked}
        onClick={() => void requestUpdate(appId)}
      >
        <Icon name={state.status === 'done' ? 'clock' : 'refresh'} />
        {(state.status === 'idle' || blocked) && '업데이트 요청'}
        {state.status === 'sending' && '요청 중…'}
        {state.status === 'done' && '요청 접수됨'}
        {state.status === 'error' && !blocked && '다시 시도'}
      </button>
    </div>
  )
}
