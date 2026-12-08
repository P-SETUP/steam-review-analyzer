// 추천 목록을 '평가 근거 충족 / 부족'으로 나누는 기준.
// 팀 협의 전 임시 추천 정책이며 팀 확정 정책이 아니다. 백엔드가 최종 순위 정책을 정하면 이 파일과
// lib/evidenceGroups.ts를 바꾸거나 지우면 된다.

/** 선택한 네 속성 각각의 최소 평가 건수(evaluated_count) */
export const MIN_EVALUATED_PER_ASPECT = 10

/** 선택한 네 속성의 평가 건수 합계의 최솟값. 고유 리뷰 수가 아니다(한 리뷰가 여러 속성에 세어질 수 있다) */
export const MIN_EVALUATED_TOTAL = 80
