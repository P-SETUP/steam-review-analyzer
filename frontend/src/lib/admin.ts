import { ApiError } from '../api/client'
import type { GameUpdateItem, RequestStatus, RunResult } from '../api/types'
import { describeError } from './errorMessage'
import { formatKst } from './format'

// 관리자 화면의 글자와 쪽 계산(2026-12-13 FE 담당자 요청, 화면 구성은 v22 관리자 부분).
// 서버 값을 고쳐 쓰지 않는다. 값이 없으면(null) 지어내지 않고 줄표나 '기록 없음'으로 적는다.

/** 요청 처리 상태(명세 v0.1 3-7, 팀 Mock schemas/admin.py). 사용자 화면의 업데이트 요청 안내도 같은 말을 쓴다 */
export const REQUEST_STATUS_LABEL: Record<RequestStatus, string> = { pending: '접수', progress: '처리 중', done: '완료' }

const RUN_RESULT_LABEL: Record<RunResult, string> = { success: '성공', failed: '실패' }

/** 마지막 실행 결과. 한 번도 실행하지 않았으면(null) '기록 없음' */
export function runResultText(result: RunResult | null): string {
  return result === null ? '기록 없음' : RUN_RESULT_LABEL[result]
}

/**
 * 요청자 칸. 사용자 로그인이 없어 서버 값은 지금 'anonymous' 하나다. 모르는 값은 '알 수 없음'.
 * mine: 이 브라우저(이 창)에서 보낸 요청이면 덧붙인다. 사용자 화면의 요청이 관리자 목록에 들어왔는지 확인하는 용도다
 */
export function requesterText(type: string, mine: boolean): string {
  const base = type === 'anonymous' ? '비회원' : '알 수 없음'
  return mine ? `${base} · 이 브라우저에서 보냄` : base
}

/** 관리자 화면의 시각. 없으면(null) 줄표, 읽을 수 없으면 '시각 확인 불가'(formatKst) */
export function adminTime(iso: string | null): string {
  return iso === null ? '—' : formatKst(iso)
}

/** 최근 성공 신규 리뷰. 성공한 적이 없으면(수집 성공 시각 null) 서버가 0을 주지만 '0건'이라고 하지 않는다 */
export function newReviewText(item: GameUpdateItem): string {
  if (item.last_collected_at === null) return '—'
  return `${item.last_new_review_count.toLocaleString('ko-KR')}건`
}

/** 요청 목록 한 쪽의 건수. 명세 v0.1 3-8의 서버 기본값과 같다 */
export const ADMIN_PAGE_SIZE = 10

/** 쪽 수. 0건이어도 1쪽이다 */
export function pageCount(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize))
}

/** '전체 12건 중 1–10번째'. 받은 쪽이 비었으면 전체 건수만 */
export function pageRangeText(total: number, page: number, pageSize: number, shown: number): string {
  if (shown === 0) return `전체 ${total.toLocaleString('ko-KR')}건`
  const start = (page - 1) * pageSize + 1
  const end = start + shown - 1
  return `전체 ${total.toLocaleString('ko-KR')}건 중 ${start === end ? start : `${start}–${end}`}번째`
}

export type AdminTab = 'games' | 'requests'

/** 주소의 ?tab=. requests만 사용자 요청 관리 */
export function tabOf(param: string | null): AdminTab {
  return param === 'requests' ? 'requests' : 'games'
}

/**
 * 요청 상태 변경 실패 안내(experiments/admin-api-spec.md 3절 오류 표, 2026-12-15).
 * 401(로그인 만료)은 화면이 로그인으로 돌려보내므로 여기 오지 않는다. 409 문구는 명세의 상황 설명을 쉬운 말로 옮긴 것이다
 */
export function statusChangeErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 404) return '이 요청을 찾을 수 없어요. 목록을 새로 불러와 주세요.'
    if (error.status === 409) return '같은 게임에 처리하지 않은 다른 요청이 있어 완료를 되돌릴 수 없어요.'
    if (error.status === 422) return '바꿀 수 없는 상태 값이에요.'
    if (error.status === 0 || error.status === 429 || error.status >= 500) return describeError(error).message
  }
  return '상태를 바꾸지 못했어요. 다시 시도해 주세요.'
}
