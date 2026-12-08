// 입문 가이드와 홈 입문 한줄평의 임시 기준. v22 프로토타입의 예시값을 그대로 옮긴 것이며 팀 협의 전이다.
// 백엔드 문서에는 한줄평 경계값이 없다(mock-guide.md의 9999003 기대 단계는 이 값과 맞는다).

/** 이보다 평가 건수가 적으면 소표본으로 보고 한줄평 판단을 보류한다 (api-spec 1-5의 v21 임시값과 같음) */
export const BEGINNER_MIN_EVALUATED = 10

/** 선호 속성은 긍정률(%), 비선호 속성은 부정률(%)로 단계를 나눈다 */
export const SUMMARY_RULE = { positiveHigh: 70, positiveMid: 50, negativeHigh: 40, negativeMid: 20 } as const
