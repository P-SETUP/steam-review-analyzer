# SETUP FE API 연동 요약

2026-12-06 · 기준: 감성분석 기준 v0.8, FE API 요구사항 v21

이 문서는 요약본이에요. 필드 이름, 타입, 예외 규칙 같은 세부 내용은 `api-spec.md`를 기준으로 봐 주세요. **가장 먼저 봐 주셨으면 하는 건 4장**이에요.

## 1. 화면별 API 연결

| 화면 | API | 핵심 데이터 |
|---|---|---|
| 추천·검색 (게임 홈 순위 배지 포함) | `GET /api/recommendations` | 순위·점수, 선택 4속성의 평가 건수, 게임명·이미지·가격·장르·플레이 방식, 분석 상태 |
| 게임 홈 | `GET /api/games/{app_id}` | 기본 정보, 소개 문구, 장점·주의, 대표 리뷰, 분석 반영 시각 |
| 입문 가이드 | `GET /api/games/{app_id}/beginner-guide` | 120분 미만 리뷰 수, 속성별 감성 건수 |
| 주요 불만 | `GET /api/games/{app_id}/complaints` | 부정률 TOP 5 속성의 부정 건수·평가 건수 |
| 상세 분석 (A·B 공용) | `GET /api/games/{app_id}/analysis` | 4개 구간 경계·리뷰 수, 속성별 전체·구간별 감성 건수 |
| 근거 리뷰 (입문·불만·상세 공통) | `GET /api/games/{app_id}/reviews` | 원문, 근거 문장, 작성 당시 플레이타임, 추천 여부, 도움됨 수, 구간 |
| 업데이트 요청 | `POST /api/games/{app_id}/update-requests` | 요청 등록 결과 |
| 관리자 | `GET /api/admin/game-updates`, `GET /api/admin/update-requests` | 게임별 수집·반영 현황과 KPI, 요청 목록 |

경로와 우선순위(P0 9개, 전체 16개)는 v21과 같아요.

## 2. v21에서 바뀐 점 (감성분석 기준 v0.8 반영)

**속성 ID** — 15개 속성 ID를 v0.8 코드로 바꿨어요.

| 범주 | 속성 ID |
|---|---|
| 플레이 | `control_combat`, `rules`, `difficulty`, `balance`, `content`, `progression`, `world` |
| 표현 | `story`, `art`, `sound` |
| 기술 | `tech` |
| 이용 환경 | `ui`, `multiplayer`, `ops`, `price` |

- v21의 `fun`, `npc_ai`, `creativity`, `localization`은 v0.8에서 **삭제**됐어요. `control`, `content_variety`, `performance`, `ui_ux`, `live_ops`는 이름이 바뀌었어요. 대응표는 `api-spec.md` 부록 A에 있어요.
- v0.8의 `other`(그 외 요소)는 15개와 별도라서 집계와 추천에 넣지 않아요.

**감성 값** — `positive` / `neutral` / `negative`에 `info`(감성 없는 정보·팁)가 추가됐어요.

- `info`는 평가 건수(분모)에 넣지 않고, `beginner-guide`와 `analysis` 응답에 `info_count`로만 따로 줘요.

**reviews 필터**

- `sentiment`는 `positive` / `neutral` / `negative`만 받아요(`info`는 조회하지 않음).
- `max_playtime_exclusive`는 `120`만 허용해요.
- `bin_ids`와 `max_playtime_exclusive`를 같이 보내면 422예요.

**불만 요인 topic_id** — 상위 3개 밖의 합계는 `etc`, 미분류는 `unclassified`로 써요. `other`는 v0.8에서 속성 이름이라 쓰지 않아요.

## 3. 백엔드 제안 (검토 부탁드려요)

| 항목 | 제안 | 명세 |
|---|---|---|
| 분석 상태별 응답 | 없는 게임만 404이고, 나머지는 200이에요. `not_analyzed`·`overall_only` 게임의 상세 API(입문·불만·분석)는 데이터 필드를 `null`로, reviews는 `total: 0`으로 줘요. 모든 분석 응답에 `analysis_status`를 넣어요 | 1-7 |
| 리뷰 수 `review_count` | 속성 라벨이 없는 리뷰도 포함해서, 분석이 끝난 리뷰 전체를 세요 | 1-6 |
| 페이지 | 마지막 페이지를 넘으면 오류 없이 `items: []`를 줘요. 정렬은 도움됨 수 → `review_id` 순으로 고정해요 | 1-8, 3-6 |
| 오류 형식 | `{ "error": { "code", "message" } }` | 1-9 |
| 중복 업데이트 요청 | 같은 게임에 미완료 요청이 있으면 `is_duplicate: true`를 주고 `request_id`는 `null`로 줘요. 다른 사람의 요청 ID를 노출하지 않기 위해서예요 | 3-7 |
| 관리자 KPI | 검색·필터와 관계없이 전체 기준으로 백엔드가 계산해서 응답에 넣어요 | 3-8 |

## 4. FE 확인 요청

| 항목 | 내용 |
|---|---|
| **v0.8 속성 ID** | FE에서도 `control_combat` 등 v0.8 ID를 그대로 쓸 수 있을까요? |
| **`fun` 삭제** | 선호도의 "재미" 선택지와 입문 "초반 플레이 재미" 카드를 어떻게 할까요? 백엔드는 카드 대신 **입문 구간(120분 미만)의 Steam 추천 비율**을 쓰는 방안을 제안해요. 이 방안을 쓰면 `beginner-guide`에 필드를 추가할게요 |
| 리뷰 마크업·근거 하이라이트 | 원문의 `[b]`, `[spoiler]` 등은 FE에서 처리할까요? 근거 문장의 위치(start/end)를 함께 주면 도움이 될까요? |
| 입문 가이드 전체 보기 | A안(감성별 대표 먼저)과 B안(도움됨 순) 중 어느 쪽으로 할까요? |
| 한국어 지원 표시 | 지원 여부 하나(`korean_supported`)로 충분할까요? |
| 체감 난이도 (P1) | v0.8에 난이도 체감 태그가 없어요. MVP에서 빼도 될까요? |
| 프로토타입 | v20 파일(관리자 화면 포함)을 받을 수 있을까요? 지금은 v17만 있어요 |

## 5. 당분간 안 되는 것·미정

- **추천 평가 0건 처리:** 평가 0건인 속성은 점수에 넣지 않아요. 순위 처리 방식은 팀 협의가 필요해요. 예를 들어 비선호로 `multiplayer`를 고르면 싱글플레이 게임이 순위에서 모두 빠질 수 있어요. 합의 전까지는 `rank`·`score`를 `null`로 줘요.
- **세부 불만 도넛 (P1):** 지금 데이터로는 만들 수 없어요. 그동안은 `topics: null`을 주고, reviews의 `sentiment=negative` 대체 조회를 써요.
- **게임 기본 정보:** 이름·이미지·가격·사양 등을 AI 수집 단계에서 받는 방향으로 확인 중이에요. 실제 데이터가 늦어지면 Mock으로 먼저 맞출게요.
