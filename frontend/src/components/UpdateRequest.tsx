import { REQUEST_STATUS_LABEL } from '../lib/admin'
import type { ErrorInfo } from '../lib/errorMessage'
import { formatKst } from '../lib/format'
import { requestUpdate, useUpdateRequest } from '../lib/updateRequests'
import { Icon } from './Icon'

function errorText(error: ErrorInfo): string {
  // 응답을 받지 못했거나 서버가 오류를 냈다고 해서 접수까지 실패했다고 단정하지 않는다.
  // 다시 요청해도 서버가 같은 게임의 미완료 요청을 하나로 유지한다(명세 3-7).
  if (error.kind === 'network' || error.kind === 'server' || error.kind === 'unknown') {
    return `${error.message} 요청이 접수됐는지는 확인하지 못했어요.`
  }
  return error.message
}

type UpdateState = ReturnType<typeof useUpdateRequest>

/** '마지막 분석 반영' 시각 줄. 반영한 적이 없으면(null) 시각을 지어내지 않는다 */
function UpdateTime({ publishedAt }: { publishedAt: string | null }) {
  return (
    <span className="update-time">
      <Icon name="clock" />
      {publishedAt === null ? (
        <span>아직 분석을 반영한 기록이 없어요</span>
      ) : (
        <span>
          마지막 분석 반영 <time dateTime={publishedAt}>{formatKst(publishedAt)}</time> KST
        </span>
      )}
    </span>
  )
}

/** 화면 낭독용 설명과 요청 단추 */
function UpdateButton({ appId, state }: { appId: number; state: UpdateState }) {
  const blocked = state.status === 'error' && !state.error.retryable
  const hintId = `update-hint-${appId}`
  return (
    <>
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
    </>
  )
}

/** 접수·중복·오류 안내(role=status) */
function UpdateFeedback({ state }: { state: UpdateState }) {
  return (
    <span className="update-feedback" role="status">
      {state.status === 'done' && !state.response.is_duplicate && (
        <>
          요청이 접수됐어요 · <span className="ut">{formatKst(state.response.requested_at)} KST</span>
        </>
      )}
      {state.status === 'done' && state.response.is_duplicate && (
        // 이 상태는 방금 받은 응답의 값이다. 이후 바뀌어도 화면이 알 방법이 없으므로 '요청 시점'이라고 밝힌다
        <>
          이미 접수된 요청이 있어요 · 요청 시점 상태: {REQUEST_STATUS_LABEL[state.response.status]} (
          <span className="ut">{formatKst(state.response.requested_at)} KST</span> 접수)
        </>
      )}
      {state.status === 'error' && <span className="update-error">{errorText(state.error)}</span>}
    </span>
  )
}

/**
 * 분석 업데이트 요청 버튼. 상태는 게임별 공통 기록(lib/updateRequests)에서 읽는다.
 * publishedAt을 넘기면 v22처럼 '마지막 분석 반영' 시각을 단추 앞에 적는다(2026-12-13 FE 담당자 결정: 게임 화면 제목 옆에 둠).
 * 반영한 적이 없으면(null) 시각을 지어내지 않는다.
 * 게임 요약 맨 위는 2026-12-13 FE 담당자 결정(상단 배치)으로 아래 두 조각을 따로 놓는다. 둘은 같은 기록을 읽어 상태가 늘 같다.
 */
export function UpdateRequest({ appId, publishedAt }: { appId: number; publishedAt?: string | null }) {
  const state = useUpdateRequest(appId)
  return (
    <div className="update-request">
      {publishedAt !== undefined && <UpdateTime publishedAt={publishedAt} />}
      <UpdateButton appId={appId} state={state} />
      <UpdateFeedback state={state} />
    </div>
  )
}

/** 게임 요약 왼쪽(게임 정보): 마지막 분석 반영 시각만 */
export function UpdateRequestStatus({ publishedAt }: { publishedAt: string | null }) {
  return (
    <div className="update-request herostatus">
      <UpdateTime publishedAt={publishedAt} />
    </div>
  )
}

/**
 * 게임 요약 오른쪽: 대표 이미지 바로 위의 '업데이트 요청' 단추(오른쪽 끝을 이미지와 맞춤)와 그 바로 아래의 접수·중복·오류 안내.
 * 안내는 이미지 너비 안에서 줄을 바꾸고 이미지 위에 겹치지 않는다(2026-12-13 FE 담당자 결정, 상단 보완)
 */
export function UpdateRequestButton({ appId }: { appId: number }) {
  const state = useUpdateRequest(appId)
  return (
    <div className="update-request heroreq">
      <UpdateButton appId={appId} state={state} />
      <UpdateFeedback state={state} />
    </div>
  )
}
