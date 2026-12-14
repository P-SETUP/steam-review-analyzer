# SETUP API 명세 최종 정리 (제안) v0.3.2

백엔드 → 프론트엔드 | 2026-12-12 | 기준: 최종 화면 `ui-final-v2.html`, AI 실데이터 전달 명세 v1(`ai-data-schema.md`), 라벨링 기준 v0.9.7

### 변경 이력

| 버전 | 날짜 | 변경 |
|---|---|---|
| v0.3.2 | 2026-12-14 | 실데이터 30게임 회의 결정: **장점·주의 최소 건수 = 통계 표본의 5%(올림), 최소 10건**(600건이면 30건), **업데이트 이후 최소 건수 30 → 20건**, **추천 점수 표본 보정**(평가 10건 미만 속성은 50점 쪽으로 당김). 응답 모양은 같다 (1-5, 3-1, 3-2) |
| v0.3.1 | 2026-12-13 | 최소 건수 변경(실데이터 회의 결정): **요약 3건**(AI가 `sample_short`로 표시한 속성만 `null`), **태그 10건**. 장점·주의는 30건 그대로. 응답 모양은 같다 (1-5, 3-3) |
| **v0.3** | 2026-12-12 | 최종 화면과 AI 실데이터 형식에 맞춘 정리. FE 답변(`SETUP_FE_답변.md`)과 v0.3 검토 답변(2026-12-12) 반영. 아래 "v0.2에서 바뀐 점" 참고. **호환되지 않는 변경이 있다**(구간 4개 → 3개, `evidence` 형식 변경, API 2개 삭제 제안) |
| v0.2 | 2026-12-10 | 사분위 구간, 플레이타임 중앙값, `sort=latest` 추가 |
| v0.1 | 2026-12-06 | 최초 작성 |

### v0.2에서 바뀐 점 (FE가 볼 것)

| # | 바뀐 점 | 영향 |
|---|---|---|
| 1 | **새 API** `GET /api/games/{app_id}/situations` (상황별 리뷰). 묶음마다 뽑은 기간 `years_used` 포함 | 상황별 리뷰 화면 |
| 2 | `/analysis` 속성마다 **요약 문장 `summary`와 해시태그 `tags`** 추가 | 게임 요약, 속성별 평가 |
| 3 | `/analysis` 플레이타임 구간 **4개 → 3개** (리뷰 수 3등분). `bin_id`는 `b1`~`b3` | 상세 분석 |
| 4 | `/reviews`에 `recommended`(추천 여부) 필터, `sentiment=info`(기타), 필터별 건수 `counts` 추가. `page_size` 최대 50 → 100 | 속성별 평가의 리뷰 전체보기, 근거 구절 모음 |
| 5 | `/games`에 표본 정보 `stats_sample`, 기준 업데이트 `reference_update` 추가 (개발사가 '주요 업데이트'로 분류한 가장 최근 공지, 3-2) | 게임 요약의 "리뷰 N건 기준", 업데이트 이전·이후 표시 |
| 6 | 최소 건수: **비율·판정 10건, 장점·주의 30건**. 요약 3건·태그 10건 (v0.3.1에서 변경) | 표본 부족 표시 |
| 7 | 장점·주의 `summary`는 AI가 만든 속성 요약 문장을 쓴다 | 게임 요약 |
| 8 | 추천 목록에 **아직 분석하지 않은 게임도 포함**(순위 없음) | 게임 추천 |
| 9 | 작성 당시 플레이타임이 없는 리뷰가 있을 수 있다. `playtime_at_review_minutes`, `bin_id`가 `null`일 수 있다 | 리뷰 카드 |
| 10 | 속성 `other` 삭제. 속성은 15개 | 코드표 |
| 11 | **삭제 제안:** `beginner-guide`, `complaints` API, `/games`의 `helpful_reviews`, `/reviews`의 `max_playtime_exclusive`·`topic_id`. 최종 화면에서 쓰는 곳이 없다 | FE에서 쓰고 있으면 알려 주세요 |
| 12 | 근거 구절 `evidence`가 문자열 배열에서 **`{ text, start, end }` 객체 배열**로 바뀐다 (FE 요청 반영, 1-10) | 하이라이트 |
| 13 | `/games`에 **Steam 추천 수 `steam_score`** 추가 (홈 화면의 Steam 추천율, 3-2) | 게임 요약 |
| 14 | 장점·주의 선정에 **방향 조건** 추가: 긍정이 더 많은 속성만 장점, 부정이 더 많은 속성만 주의 (3-2) | 게임 요약 |

### 이전 FE 답변(`SETUP_FE_답변.md`) 반영

| FE 답변 | v0.3 반영 |
|---|---|
| 분석 상태별 응답·리뷰 수·페이지·KPI 동의 | 그대로 유지 (1-6, 1-7, 1-8, 3-7) |
| 오류 문구는 FE가 `code`에 맞춰 작성 | 동의. `message`는 개발 확인용 기본 문구다 (1-9) |
| 중복 업데이트 요청은 개별 상태 추적 없음 | 동의 (3-6) |
| 속성 표시 이름은 FE가 관리 | 동의 (1-3) |
| 리뷰 마크업은 FE 처리, 스포일러 기본 숨김 | 반영 (1-6) |
| 근거 구절 `start`·`end` 제공, 위치 단위·끝 포함 여부 합의 요청 | **제공한다.** JS 문자열 인덱스 기준, `end` 미포함 (1-10) |
| 체감 난이도 (`difficulty_tags` 대기) | AI 답변: 난이도 태그는 없다. `difficulty` 속성의 건수와 `summary`로 보여 준다. 입문 가이드 API를 삭제 제안하면서 `difficulty_tags`도 없어진다 |
| 입문 가이드의 '2시간 미만 Steam 추천 비율' 건수 | 최종 화면에 입문 가이드가 없어서 추가하지 않았다. 입문자는 상황별 리뷰 `beginner` 묶음으로 보여 준다. 여전히 필요하면 알려 주세요 |
| 업데이트 후속 상태(GET·PATCH)를 P0로 | 아직 **팀 협의** 중이라 P1로 두었다 (4장) |

### v0.3 검토 답변(2026-12-12) 반영

| FE 답변 | 반영 |
|---|---|
| 최소 건수 10건·30건 동의. 첫 전달 데이터에서 요약이 나오는 속성 수를 본 뒤 30건을 다시 확인하고, 빈 속성이 많으면 20건 검토 | 동의. 4장에 확인 항목으로 추가. 값을 바꾸면 AI의 `min_mentions_for_summary`도 함께 바뀌어야 한다 (1-5) |
| 감성 값(기타는 평가 건수에서 제외) 동의 | 그대로 (1-4) |
| `beginner-guide`·`complaints` 등 삭제 제안 동의 | 삭제 확정 (2장) |
| 현재 Mock 서버는 그대로 두고, v0.3 Mock 시점 문의 | 현재 Mock(v0.2)은 v0.3 Mock을 올릴 때까지 그대로 둔다. v0.3 Mock은 2026-12-12 중 공개하기로 했다 |
| Steam 추천율을 `/games`에 추가 | **반영.** `steam_score` (3-2) |
| 장점은 긍정>부정, 주의는 부정>긍정인 속성만 | **반영** (3-2) |
| 입문 가이드 Steam 추천 비율은 불필요, 입문자는 상황별 리뷰로 | 확인. 추가하지 않는다 |
| 같은 속성을 선호·비선호 양쪽에 고르는 것은 화면에서 막기 | 확정. API는 422 (3-1) |

### 최종개편 화면 v4.1(2026-12-12) 반영

| FE 변경 | API 영향 |
|---|---|
| 첫 화면 선호 기준 고르기, 요약의 '내 기준으로 보면' 결론·카드 4장, 추천 이유 한 줄, 상황별 묶음 결론 한 줄 | 없음. FE가 건수로 문장을 만든다(`/analysis`, `/recommendations`의 `aspects`, `/situations`의 `top_aspects`·리뷰 라벨). 판정 숫자 기준은 협의(4장) |
| 요약의 Steam 추천율 | `/games` `steam_score` (3-2) |
| 요소별 평가의 "○○ 시간대별로 보기 →" | 없음 (`/analysis` 구간 건수) |
| 용어: 속성 → 요소, 표본 부족 → 리뷰 적음, 언급 비율 → 이야기한 비율 | 없음. 화면 용어만 바뀐다. API 이름(`aspect_id` 등)과 이 문서의 "속성"은 그대로 둔다 |
| 탭 이름·순서 | 없음 |
| 평가 30건 미만이면 % 대신 "18건 중 16건", 그래프의 10건 미만 구간은 건수 | 없음. 건수는 이미 있다 |
| 추천 점수를 반올림 정수로 표시 | 없음. API는 소수 첫째 자리까지 주고, 순위는 반올림 전 점수로 정한다. 그래서 표시 점수가 같아도 순위가 다를 수 있다 |
| 업데이트 이전·이후 표시, 구분선, '업데이트 이후' 묶음 보류 | **보류 해제.** 기준은 3-2 `reference_update`, 묶음은 `/situations`의 `after_update` (3-5) |

| 표시 | 뜻 |
|---|---|
| **확정** | 팀 합의 또는 기준 문서에 이미 정해진 것 |
| **제안** | 백엔드 제안. 이견이 없으면 이대로 구현 |
| **협의** | 팀이 정해야 함. 정해질 때까지 임시값을 쓰거나 `null` |

응답 예시의 숫자는 형식 설명용이다.

---

## 0. 데이터 출처

| 데이터 | 만드는 곳 | 쓰는 API |
|---|---|---|
| **통계 표본**: 게임당 리뷰 최대 600건 + 속성 라벨 | AI (`reviews_stats.json`) | 모든 건수·비율·구간·중앙값, `/reviews`, 장점·주의, 추천 |
| **상황별 리뷰**: 입문자·플레이타임 상위 1%·환불, 묶음마다 최대 30건 | AI (`reviews_situations.json`) | `/situations`**만** |
| 게임 소개(`headline`, `description`), 속성 요약·해시태그, 표본 정보 | AI (`games.json`) | `/games`, `/analysis` |
| 이름·이미지·가격·장르·플레이 방식·사양·한국어·게임패드 | 백엔드가 Steam 상점에서 가져옴 | `/games`, `/recommendations` |
| 기준 업데이트 | 백엔드가 Steam 공지의 개발사 분류('주요 업데이트')로 고름 (3-2) | `/games`, `/situations` |

- **통계 표본 규칙 (AI 확정):** 최근 1년의 유효 리뷰에서 무작위 600건. 모자라면 1년씩 과거로 넓혀 채운다. 그래도 모자라면 있는 만큼 쓴다. 리뷰 폭탄 기간과 무료로 받은 리뷰도 **포함**한다. 실제로 쓴 기간은 `/games`의 `stats_sample`에 있다.
- 상황별 리뷰는 조건으로 골라낸 리뷰라 **통계에 넣지 않는다**. 같은 리뷰가 통계 표본과 상황별 리뷰에 모두 있을 수 있다.
- 게임 데이터는 게임 단위로 **통째로 교체**된다. 업데이트되면 그 게임의 숫자, 리뷰, 구간 경계가 모두 새 값으로 바뀐다.

---

## 1. 공통 규칙

### 1-1. 기본

| 항목 | 내용 |
|---|---|
| 기본 경로 | `/api` |
| 형식 | JSON, UTF-8 |
| 개발 서버 | `http://localhost:8000` (자동 문서 `/docs`) |
| CORS | 개발 중 `http://localhost:5173` 허용 |

### 1-2. 식별자

| 대상 | 필드 | 타입 | 비고 |
|---|---|---|---|
| 게임 | `app_id` | int | Steam AppID |
| 리뷰 | `review_id` | **string** | Steam `recommendationid` (JS 숫자 정밀도 때문에 문자열) |
| 속성 | `aspect_id` | string | 1-3의 코드 |
| 상황 묶음 | `situation_id` | string | `beginner`, `top_playtime`, `refunded` |
| 업데이트 요청 | `request_id` | string | UUID |

### 1-3. 속성 15개 (라벨링 기준 v0.9.7, 확정)

| aspect_id | 표시 이름 | 범주 (category_id) |
|---|---|---|
| `control_combat` | 조작·전투 | 플레이 (`play`) |
| `rules` | 규칙·전략 | 플레이 |
| `difficulty` | 난이도 | 플레이 |
| `balance` | 밸런스·운 | 플레이 |
| `content` | 콘텐츠 | 플레이 |
| `progression` | 성장·진행 속도 | 플레이 |
| `world` | 맵·월드 | 플레이 |
| `story` | 스토리·세계관·캐릭터 | 표현 (`presentation`) |
| `art` | 그래픽·아트 | 표현 |
| `sound` | 사운드·분위기 | 표현 |
| `tech` | 최적화·버그·서버 | 기술 (`technical`) |
| `ui` | UI·편의·안내 | 이용 환경 (`environment`) |
| `multiplayer` | 멀티플레이·유저 환경 | 이용 환경 |
| `ops` | 업데이트·운영 | 이용 환경 |
| `price` | 가격·과금 | 이용 환경 |

- **`other`는 없어졌다.** FE 코드표에서 빼 주세요.
- API는 `aspect_id`만 보낸다. 화면에 표시할 이름은 FE가 관리한다(FE 답변).
- 응답의 속성 목록은 항상 이 순서로 15개를 다 보낸다(0건 포함).

### 1-4. 감성 값

| AI 라벨 | API 값 | 평가 건수(분모)에 포함 |
|---|---|---|
| 긍정 | `positive` | 포함 |
| 보통 | `neutral` | 포함 |
| 부정 | `negative` | 포함 |
| 기타 (감성 없는 정보·팁) | `info` | **제외**. `info_count`로 따로 센다 |

- 한 리뷰가 같은 속성에 감성 평가와 기타를 함께 가지면 감성 1건, info 1건으로 따로 센다.
- 기타 리뷰는 `/reviews?sentiment=info`로 볼 수 있다(제안). 실데이터에 기타 리뷰가 얼마나 있는지 보고, 화면에 보여 줄지는 최종 결정한다. `sentiment`를 생략하면 지금처럼 기타는 빠진다.

### 1-5. 집계 규칙과 최소 건수

| 규칙 | 내용 | 수준 |
|---|---|---|
| 세는 단위 | 리뷰 1개 × 속성 1개 = 1건 | 확정 |
| 평가 건수 | `evaluated_count = positive_count + neutral_count + negative_count` | 확정 |
| 긍정률·부정률 | 긍정(부정) ÷ 평가 건수. FE가 계산한다. 평가 0건이면 비율 없음("평가 없음"), 0%가 아니다 | 확정 |
| **언급 비율** | 그 구간 리뷰 중 그 속성을 평가한 리뷰의 비율 = 구간의 속성 `evaluated_count` ÷ 구간 `review_count`. 긍정률과 다른 값이다 | 제안 |
| Steam 추천과 감성 | 별개 값이며 서로 바꿔 쓰지 않는다 | 확정 |

**최소 건수 (결정 2026-12-12, 요약·태그는 2026-12-13 변경)**

| 기준 | 값 | 쓰는 곳 |
|---|---|---|
| 비율·판정을 보여 주는 최소 평가 건수 | **10건** | 속성 카드의 원 그래프, 속성별 평가의 판정·막대, 장단점 상세의 대표 목록, 변화 그래프의 구간별 점 |
| 요약 문장 | **3건** (AI 기준) | `/analysis`의 `summary` |
| 해시태그 | **10건** (비율과 같은 기준) | `/analysis`의 `tags` |
| 장점·주의에 넣는 최소 평가 건수 | **통계 표본 리뷰 수의 5%(올림), 최소 10건** (v0.3.2). 600건 → 30건, 300건 → 15건, 200건 이하 → 10건 | `/games`의 `strengths`·`cautions` |
| 추천 점수를 그대로 쓰는 최소 평가 건수 | **10건** (v0.3.2). 미만이면 보정 (3-1) | `/recommendations`의 `score` |

- 요약 3건은 AI가 요약을 만드는 기준(`min_mentions_for_summary`)이다. AI는 평가 3건 미만인 속성을 `sample_short`로 표시하고, 백엔드는 그 속성의 `summary`를 `null`로 준다. 백엔드는 그 밖에 요약을 거르지 않는다.
- 그래서 평가가 3~9건이면 비율 없이 요약 문장만 있을 수 있다. 10건 미만 요약은 AI가 "많아요·대부분" 대신 "~라는 의견이 있어요"처럼 쓰도록 프롬프트를 고친다(FE 요청, AI 담당).
- 장점·주의(최소 10건 이상)에 뽑힌 속성에는 요약 문장이 항상 있다.
- 위 숫자는 백엔드가 판정해서 내려주지 않는다. FE가 건수로 판단한다. 단 `summary`는 3건 미만, `tags`는 10건 미만이면 `null`로 온다.

### 1-6. 단위와 형식

- 플레이타임: 분 단위 정수. **작성 당시 플레이타임이 없는 리뷰는 `null`**이다(0이 아님). 이런 리뷰는 구간·중앙값 계산에서 빠진다.
- 구간은 `min_minutes` 포함, `max_minutes_exclusive` 미포함. 마지막 구간의 상한은 `null`.
- 중앙값·분위수는 분 단위 정수로 반올림한다(0.5는 올림). 대상이 0건이면 `null`.
- 날짜·시각: ISO 8601, KST (`2026-12-06T18:15:00+09:00`).
- 건수 필드는 `_count`로 끝나며 항상 숫자(0 포함)다.
- 목록은 결과가 없어도 `[]`다. `null`은 "아직 분석하지 않음" 또는 "해당 값 없음"이다.
- 리뷰 수(`review_count`)는 속성 라벨이 하나도 없는 리뷰(`aspects: []`, 예: "갓겜")도 센다.
- 리뷰 `text`에는 Steam 마크업(`[h2]`, `[b]`, `[spoiler]`)과 줄바꿈, 욕설이 원문 그대로 있다. 마크업은 FE가 처리한다(스포일러는 기본으로 가리고 누르면 표시, FE 답변). 욕설을 가릴지는 FE가 정한다.

### 1-7. 분석 상태 `analysis_status`

| 값 | 뜻 |
|---|---|
| `ready` | 분석 데이터가 있음 |
| `overall_only` | 게임 전체 집계만 있음 (실데이터에서는 쓰지 않을 예정. 값은 남겨 둔다) |
| `not_analyzed` | 아직 분석하지 않음 |

없는 게임만 404다. 있는 게임은 모두 200으로 응답하고, `analysis_status`로 화면을 나눈다.

| API | `ready` | `overall_only` | `not_analyzed` |
|---|---|---|---|
| recommendations | 포함 | 포함 | **포함, 순위 없음** (v0.3) |
| games | 전체 | 전체 | 기본 정보만. 분석 필드는 `null` |
| analysis, situations | 전체 | 데이터 필드 `null` | 데이터 필드 `null` |
| reviews | 전체 | `total: 0, items: []` | `total: 0, items: []` |

서비스 대상 게임 목록(분석 전 게임을 어디까지 보여 줄지)은 **협의** 중이다.

### 1-8. 페이지

- 요청: `page`(1부터), `page_size`(기본 3, **최대 100**).
- 응답: `{ "total", "page", "page_size", "items": [] }`. 결과가 없으면 `total: 0, items: []`.
- 마지막 페이지를 넘어도 오류가 아니다(`items: []`).

### 1-9. 오류 응답

```json
{ "error": { "code": "GAME_NOT_FOUND", "message": "게임을 찾을 수 없어요." } }
```

| HTTP | code | 상황 |
|---|---|---|
| 422 | `INVALID_PARAMETER` | 없는 aspect_id, 선호 속성 개수 오류, 잘못된 bin_id 등 |
| 404 | `GAME_NOT_FOUND`, `REQUEST_NOT_FOUND` | 없는 게임·요청 |
| 401 / 403 | `UNAUTHORIZED` | 관리자 API (인증 도입 후) |
| 429 | `TOO_MANY_REQUESTS` | 업데이트 요청 남용 |
| 500 | `INTERNAL_ERROR` | 서버 오류 |

`message`는 개발 확인용 기본 문구다. 사용자에게 보여 줄 문구는 FE가 `code`에 맞춰 작성한다(FE 답변).

### 1-10. 근거 구절 위치 (v0.3, FE 요청 반영)

근거 구절 `evidence`는 모든 응답에서 아래 객체의 배열이다.

```json
{ "text": "보스가 너무 재밌어서", "start": 37, "end": 48 }
```

| 필드 | 설명 |
|---|---|
| `text` | 근거 구절. 위치를 찾았으면 원문에서 잘라 낸 그대로다(`text`와 공백까지 같다) |
| `start` | 리뷰 `text` 안에서 구절이 시작하는 위치 |
| `end` | 구절이 끝난 **다음** 위치 (**미포함**). 그래서 JS `review.text.slice(start, end)`가 구절이 된다 |

- **위치 단위:** JS 문자열 인덱스(UTF-16 코드 단위)다. 이모지처럼 두 단위를 쓰는 문자가 있어도 JS `slice`와 맞는다.
- **찾는 방법:** AI가 공백을 하나로 정리해서 근거 구절을 보내기 때문에, 백엔드가 공백 차이를 무시하고 원문에서 찾는다.
  - 같은 구절이 여러 번 나오면 처음 나온 위치를 준다.
- **못 찾는 경우:** `start`, `end`가 `null`이고 `text`는 AI가 보낸 구절 그대로다. 하이라이트 없이 구절만 보여 주면 된다.
- 위치는 Steam 마크업을 지우기 **전** 원문 기준이다. FE가 마크업을 지울 때는 위치를 함께 옮겨야 한다.

---

## 2. API 목록

| 우선 | Method | 경로 | v0.3 |
|---|---|---|---|
| P0 | GET | `/api/recommendations` | 분석 전 게임 포함 |
| P0 | GET | `/api/games/{app_id}` | 필드 추가·삭제 |
| P0 | GET | `/api/games/{app_id}/analysis` | 3구간, 요약·태그 추가 |
| P0 | GET | `/api/games/{app_id}/reviews` | 필터·건수 추가 |
| P0 | GET | `/api/games/{app_id}/situations` | **신규** |
| P0 | POST | `/api/games/{app_id}/update-requests` | 그대로 |
| P0 | GET | `/api/admin/game-updates` | 그대로 |
| P0 | GET | `/api/admin/update-requests` | 그대로 |
| P1 | POST | `/api/admin/login` | 그대로 |
| P1 | GET | `/api/update-requests/{request_id}` | 그대로 |
| P1 | PATCH | `/api/admin/update-requests/{request_id}` | 그대로 |
| P2 | GET | `/api/aspects` | 그대로 |
| — | GET | `/api/games/{app_id}/beginner-guide` | **삭제 확정** (입문자는 상황별 리뷰로 대체) |
| — | GET | `/api/games/{app_id}/complaints` | **삭제 확정** (장점·단점 상세는 `/analysis` 건수로 계산) |

### 화면별 사용 API

| 화면 | 쓰는 API | FE가 계산하는 것 |
|---|---|---|
| 게임 추천 | `/recommendations` | 이름 검색(목록 안에서 거름), 선호 기준 팝업 |
| 게임 요약 | `/games`, `/analysis` | "내 기준으로 본 평가" 문장, 내가 고른 속성 카드(건수 + `summary`) |
| 속성별 평가 | `/analysis`, `/reviews` | 판정(긍정·부정 차이), 근거 구절 모음(리뷰 1건당 구절 1개, 중복 제거) |
| 상황별 리뷰 | `/situations` | 더 보기 |
| 상세 분석 | `/analysis`, `/reviews?bin_ids=` | 언급 비율, 구간별 긍정·부정 비율, 변화 문장 |
| 장단점 상세 | `/analysis` | 그쪽 평가 10건 이상이고 반대쪽보다 많은 속성 묶기, 정렬 |

---

## 3. API 상세

### 3-1. GET /api/recommendations

**요청**

| 파라미터 | 필수 | 설명 |
|---|---|---|
| `positive` | 필수 | 선호 속성 2개, 쉼표 구분, 순서 = 순위 (예: `story,control_combat`) |
| `negative` | 필수 | 비선호 속성 2개 (예: `tech,price`) |

개수가 2가 아니거나 없는 aspect_id면 422. 같은 속성을 선호·비선호 양쪽에 고르면 422다(**확정**: FE가 화면에서 막는다).

**응답**

```json
{
  "total": 7,
  "items": [{
    "app_id": 1627720, "rank": 1, "score": 71.4, "analysis_status": "ready",
    "last_published_at": "2026-12-12T18:15:00+09:00",
    "name_ko": "P의 거짓", "name_en": "Lies of P", "image_url": "https://…/header.jpg",
    "price": { "is_free": false, "amount": 64800, "currency": "KRW" },
    "genres": ["액션", "RPG"], "play_modes": ["싱글플레이"],
    "aspects": [
      { "aspect_id": "story", "positive_count": 55, "neutral_count": 2,
        "negative_count": 5, "evaluated_count": 62 }
    ]
  }, {
    "app_id": 9999002, "rank": null, "score": null, "analysis_status": "not_analyzed",
    "last_published_at": null, "name_ko": "…", "…": "…",
    "aspects": null
  }]
}
```

- `aspects`: 선택한 4개 속성. 순서는 선호1, 선호2, 비선호1, 비선호2. 분석 전 게임은 `null`.
- **추천 점수 (v0.3.2):** 선호1 점수 × 0.3 + 선호2 점수 × 0.2 + 비선호1 점수 × 0.3 + 비선호2 점수 × 0.2. 100점 만점이고 소수 첫째 자리로 반올림한다.
  - 속성 점수(0~100): 선호 속성은 긍정률, 비선호 속성은 100 − 부정률.
  - **표본 보정:** 보정 점수 = 50 + (속성 점수 − 50) × min(평가 건수 / 10, 1). 평가 10건 이상이면 속성 점수 그대로, 1~9건이면 50점(중립)에서 건수만큼만 실제 평가 쪽으로 옮긴다. 평가 1건에 긍정률 100%인 속성이 최대 점수를 받지 않게 하려는 것이다.
  - 예: 가중치 0.3 속성은 15점에서 시작해 10건까지 긍정 1건당 +1.5점, 부정 1건당 −1.5점(보통은 선호 속성에서 0점, 비선호 속성에서 +1.5점).
  - 추천 카드의 표본 근거 문구('4개 요소 평가 근거 확보', '일부 요소 표본 부족', '전체 요소 표본 부족')는 FE가 `aspects[].evaluated_count`와 10건 기준으로 정한다. API에 필드를 더하지 않는다.
- 4개 속성 중 하나라도 평가 0건이면 `rank`·`score`는 `null`이다. 분석 전 게임도 `null`이다.
- 정렬: 순위 있는 게임(점수 높은 순, 동점이면 `app_id` 작은 순) → 순위 없는 게임(`app_id` 순).
- 함께 정할 것(협의): "평가 없음"과 "해당 없음"(예: 싱글 게임의 `multiplayer`)을 구분할지.

### 3-2. GET /api/games/{app_id}

```json
{
  "app_id": 1627720, "analysis_status": "ready",
  "last_published_at": "2026-12-12T18:15:00+09:00",
  "name_ko": "P의 거짓", "name_en": "Lies of P", "image_url": "https://…/header.jpg",
  "genres": ["액션", "어드벤처", "RPG"], "play_modes": ["싱글플레이"],
  "price": { "is_free": false, "amount": 64800, "currency": "KRW" },
  "korean_supported": true,
  "gamepad_support": true,
  "requirements": { "minimum": "…", "recommended": "…" },
  "headline": "피노키오 이야기를 어둡게 재해석한 소울라이크 액션 RPG",
  "description": "벨 에포크 시대를 닮은 도시 크라트에서 …",
  "stats_sample": {
    "review_count": 600, "population_count": 1676, "years_used": 2,
    "oldest_review_at": "2024-12-26T20:23:26+09:00",
    "newest_review_at": "2026-12-12T13:45:30+09:00",
    "collected_at": "2026-12-12T19:08:45+09:00"
  },
  "reference_update": {
    "date": "2025-06-07T07:34:24+09:00",
    "title": "Lies of P Patch Notes: Overture Launch",
    "before_count": 188, "after_count": 220,
    "display": true, "hidden_reason": null
  },
  "steam_score": {
    "korean": { "positive_count": 5354, "negative_count": 435, "total_count": 5789, "label": "Very Positive" },
    "all":    { "positive_count": 78362, "negative_count": 7225, "total_count": 85587, "label": "Very Positive" }
  },
  "strengths": [{
    "aspect_id": "art", "positive_count": 52, "evaluated_count": 58,
    "playtime_median_minutes": 2040,
    "summary": "디자인과 그래픽 완성도가 높다는 평가가 많아요.",
    "representative_review": {
      "review_id": "1234567890", "text": "…",
      "evidence": [{ "text": "…", "start": 12, "end": 30 }],
      "playtime_at_review_minutes": 84, "helpful_votes": 42
    }
  }],
  "cautions": [{
    "aspect_id": "progression", "negative_count": 30, "evaluated_count": 41,
    "playtime_median_minutes": 2700,
    "summary": "…", "representative_review": { "…": "…" }
  }]
}
```

| 필드 | 설명 |
|---|---|
| 기본 정보 (`name_ko`~`requirements`) | 백엔드가 Steam 상점에서 가져온다. `korean_supported`는 인터페이스·자막·음성 중 하나라도 한국어가 있으면 `true` |
| `headline`, `description` | AI(LLM)가 만든 게임 소개. 리뷰 평가는 들어 있지 않다. 분석 전 게임은 `null` |
| `stats_sample` (v0.3) | 통계 표본 정보. 화면 문구 예: "최근 {years_used}년 리뷰 {population_count}건 중 {review_count}건 기준". 분석 전 게임은 `null` |
| `stats_sample.review_count` | 표본 리뷰 수. 보통 600, 리뷰가 적은 게임은 더 적다 |
| `stats_sample.population_count` | 대상 기간의 유효 리뷰 수(600건을 뽑기 전) |
| `stats_sample.years_used` | 표본을 채우려고 넓힌 햇수. 1이면 최근 1년만 썼다 |
| `stats_sample.oldest_review_at` / `newest_review_at` | 표본에 실제로 들어간 가장 오래된·최신 리뷰 작성 시각 |
| `stats_sample.collected_at` | AI가 리뷰를 수집한 시각 |
| `last_published_at` | 백엔드가 이 데이터를 서비스에 반영한 시각 |
| `steam_score` (v0.3) | Steam 전체 리뷰의 추천·비추천 수. `korean`은 한국어 리뷰, `all`은 전체 언어다. 리뷰 폭탄 기간을 **포함**한다. 추천율은 FE가 `positive_count ÷ total_count`로 계산한다. `label`은 Steam 평가 문구 원문(영어)이다. 분석 전 게임은 `null` |
| `reference_update` (v0.3) | 리뷰의 "업데이트 이전·이후" 표시 기준. 아래 "기준 업데이트". 분석 전 게임은 `null` |

**기준 업데이트 `reference_update` (v0.3, 결정 2026-12-12)**

Steam 공지에서 개발사가 직접 붙인 분류(`주요 업데이트` / `일반 업데이트` / `소규모 패치`) 중 **가장 최근의 주요 업데이트**를 기준으로 쓴다.

| 필드 | 설명 |
|---|---|
| `date` | 그 공지의 날짜. 데이터 수집 시각 이전 것만 본다. 주요 업데이트가 없을 때만 `null`(숨기는 경우에도 날짜는 준다) |
| `title` | 그 공지 제목 |
| `before_count`, `after_count` | 통계 표본에서 `date`보다 앞에 쓴 리뷰 수, 같거나 뒤에 쓴 리뷰 수. `created_at`(처음 쓴 시각)으로 센다. `date`가 `null`이면 둘 다 `null` |
| `display` | `true`일 때만 이전·이후 표시, 구분선, `/situations`의 `after_update` 묶음을 보여 준다 |
| `hidden_reason` | 숨기는 이유. `display`가 `true`면 `null` |

| `hidden_reason` | 뜻 | 안내 문구 예 |
|---|---|---|
| `no_major_update` | 주요 업데이트로 분류된 공지가 없다 (`date: null`) | 표시 없음 |
| `before_sample_period` | 이전 리뷰가 0건 = 주요 업데이트가 표본 기간보다 앞이라 표본 전체가 "이후"가 된다 | "리뷰를 모은 기간(최근 {`stats_sample.years_used`}년)에는 주요 업데이트가 없었어요 · 마지막 주요 업데이트 {`date`}" |
| `too_few_after` | 이후 리뷰가 **20건 미만**이라 업데이트 뒤 반응을 볼 수 없다 | "업데이트 이후 리뷰가 아직 적어요" (또는 표시 없음) |

- 이전 리뷰가 몇 건뿐이어도 숨기지 않는다. "이전 작성" 표시는 그 리뷰 한 건에 대해 사실이기 때문이다. 이전이 0건일 때만 숨긴다.
- "최근 몇 년"의 기준값은 따로 없다. 게임마다 표본 기간(`years_used`)에 맞춘다.
- 이후 최소 건수는 **20건**이다(v0.3.2, 실데이터 30게임을 보고 30건에서 낮춤).
- 기준 업데이트는 데이터를 반영할 때 한 번 정한다. 화면을 열 때마다 Steam을 부르지 않는다.
- Steam 공지 목록 주소는 공식 문서가 없는 상점 내부 주소다. 받아 오지 못하면 `no_major_update`로 두고 화면은 숨긴다.
- 개발사가 분류를 잘못 붙이는 경우가 실제로 있다(예: 배틀그라운드는 홍보 이벤트에 '주요 업데이트'를 붙임). 관리자가 날짜를 고치거나 끄는 기능은 v0.3에 넣지 않았다(4장에서 협의 중). 넣게 되면 `hidden_reason` 값이 하나 늘어난다.

**장점·주의 (`strengths`, `cautions`) (v0.3)**

- 대상: 평가 건수가 **통계 표본 리뷰 수의 5%(올림) 이상, 최소 10건**인 속성 (v0.3.2). 표본 수는 `stats_sample.review_count`다.
- **방향 조건 (FE 제안 반영):** 긍정이 부정보다 많은 속성만 장점 후보, 부정이 긍정보다 많은 속성만 주의 후보다. `positive_count = negative_count`인 속성은 어느 쪽에도 넣지 않는다.
- 주의: 주의 후보 중 부정률 높은 순 3개. 장점: 장점 후보 중 긍정률 높은 순 3개.
  - 동점은 평가 건수 많은 순, 그다음 `aspect_id` 순으로 정한다.
  - 한 속성은 장점과 주의에 동시에 들어가지 않는다.
- 후보가 3개보다 적으면 그만큼만 준다(`[]` 포함). 분석 전 게임은 `null`이다.
- 최소 긍정률·부정률은 없다(협의). 방향 조건만 있으므로 긍정이 부정보다 조금만 많아도(예: 긍정률 45%, 부정률 40%) 장점이 될 수 있다.
- `summary`: AI가 그 속성의 리뷰 근거로 만든 요약 문장이다(`/analysis`의 같은 속성 `summary`와 같다).
  - 장점·주의 전용 문장이 아니라서, 긍정과 부정을 함께 말할 수 있다(예: "…호평받지만, …는 아쉽다는 의견이 많아요").
- `playtime_median_minutes`: 그 속성을 평가한 리뷰 전체(긍정·보통·부정)의 작성 당시 플레이타임 중앙값이다.
- `representative_review`: 그 속성에 장점이면 긍정, 주의면 부정 라벨이 붙은 리뷰 중 1건이다. 아래 선정 규칙으로 고른다. 없으면 `null`이다. `playtime_at_review_minutes`는 `null`일 수 있다.

**리뷰 선정 규칙 (확정, 사람이 고르지 않음)**

1. 쓸 수 없는 리뷰를 뺀다: 빈 리뷰(마크업·공백뿐), 같은 게임의 같은 내용 중복(가장 먼저 쓴 1건만 남김), 링크가 있는 스팸·광고. 욕설만으로는 빼지 않는다.
2. 도움됨 수가 가장 많은 1건을 고른다. 동률이면 최신 리뷰, 그래도 같으면 `review_id`가 큰 쪽이다.

그래서 대표 리뷰는 같은 조건으로 `/reviews`(기본 정렬)를 열었을 때, 1번에서 빼는 리뷰를 건너뛴 첫 리뷰와 같다. `/reviews` 목록 자체는 중복 리뷰도 빼지 않는다.

**삭제 제안:** `helpful_reviews`(가장 유용한 추천·비추천 리뷰). 최종 화면에서 쓰는 곳이 없다.

**Steam 추천율:** 홈 화면에 넣기로 해서 `steam_score`로 내려준다. 600건 표본의 추천 비율과 섞지 않는다(AI 명세).

### 3-3. GET /api/games/{app_id}/analysis

```json
{
  "app_id": 1627720, "analysis_status": "ready", "last_published_at": "…",
  "review_count": 600,
  "playtime_median_minutes": 1800,
  "bins": [
    { "bin_id": "b1", "min_minutes": 0, "max_minutes_exclusive": 1200, "review_count": 200 },
    { "bin_id": "b2", "min_minutes": 1200, "max_minutes_exclusive": 2640, "review_count": 199 },
    { "bin_id": "b3", "min_minutes": 2640, "max_minutes_exclusive": null, "review_count": 200 }
  ],
  "aspects": [{
    "aspect_id": "control_combat",
    "playtime_median_minutes": 1920,
    "overall": { "positive_count": 61, "neutral_count": 14, "negative_count": 37,
                 "evaluated_count": 112, "info_count": 9 },
    "bins": [
      { "bin_id": "b1", "positive_count": 18, "neutral_count": 5,
        "negative_count": 14, "evaluated_count": 37, "info_count": 3 }
    ],
    "summary": "퍼펙트 가드의 손맛과 묵직한 타격감이 호평받지만, 구르기 판정은 아쉽다는 의견이 많아요.",
    "tags": { "positive": ["#퍼펙트가드", "#타격감"], "negative": ["#구르기판정"] }
  }]
}
```

**구간 (v0.3: 3구간)**

- 통계 표본에서 작성 당시 플레이타임이 있는 리뷰를 플레이타임 순으로 세워 **리뷰 수가 같도록 3등분**한다(결정 2026-12-12, 최종 화면 기준).
  - 경계값 T1, T2는 1/3·2/3 분위수다. 계산 방식은 Python `statistics.quantiles(n=3, method="inclusive")`이고, 분 단위로 반올림한다.
  - `b1` = [0, T1), `b2` = [T1, T2), `b3` = [T2, 상한 없음).
- 구간은 항상 3개다.
  - 같은 값이 경계에 몰리면 구간 리뷰 수가 조금 다를 수 있다.
  - 경계가 같아지면 빈 구간이 생길 수도 있다.
- 구간 이름(예: "20시간 미만")은 FE가 경계값으로 만든다. 상한은 미포함이다.
- 구간 경계는 데이터를 반영할 때 정하고 리뷰마다 `bin_id`를 저장한다. 그래서 `/analysis`와 `/reviews`는 같은 기준을 쓴다.
- 플레이타임이 없는 리뷰는 어느 구간에도 들어가지 않는다. 그래서 `bins[].review_count`의 합이 `review_count`보다 작을 수 있다.

**필드**

| 필드 | 설명 |
|---|---|
| `review_count` (v0.3) | 통계 표본 리뷰 수 (`/games`의 `stats_sample.review_count`와 같다) |
| `playtime_median_minutes` | 표본 전체의 작성 당시 플레이타임 중앙값. v0.2와 달리 구간 경계와 같지 않다 |
| `aspects[].playtime_median_minutes` | 그 속성을 평가한 리뷰 전체(긍정·보통·부정)의 중앙값. 평가 0건이면 `null` |
| `aspects[].overall`, `aspects[].bins` | 게임 전체와 구간별 건수. 15개 속성 × 3구간을 항상 보낸다 |
| `aspects[].summary` (v0.3) | AI가 그 속성의 근거 문장으로 만든 요약 한 문장. **평가 3건 미만이면 `null`** (v0.3.1) |
| `aspects[].tags` (v0.3) | 긍정·부정 쪽 세부 주제 해시태그, 각 0~2개(`#` 포함). **평가 10건 미만이면 `null`** (v0.3.1). 한쪽 근거가 적으면 그쪽은 `[]` |

- 해시태그는 게임마다 AI가 새로 만든다. 게임끼리 같은 이름이라는 보장이 없으니 **표시용으로만** 쓰고, 필터나 검색 키로 쓰지 말아 주세요.
- `overall_only` / `not_analyzed`이면 `review_count`, `playtime_median_minutes`, `bins`, `aspects`가 `null`이다.

### 3-4. GET /api/games/{app_id}/reviews

통계 표본에서 한 속성의 리뷰를 찾는다. 항목 1개 = 리뷰 1개 × 속성 1개.

**요청**

| 파라미터 | 필수 | 설명 |
|---|---|---|
| `aspect_id` | 필수 | 15개 중 하나 |
| `sentiment` | 선택 | `positive` / `neutral` / `negative` / `info`(v0.3, 제안). 생략하면 긍정·보통·부정 전체(기타 제외) |
| `recommended` | 선택 | (v0.3) `true`: 게임을 추천한 리뷰만, `false`: 비추천만. 생략하면 전체 |
| `bin_ids` | 선택 | `b1,b3`처럼 쉼표로 구분. 목록 안은 "또는". `b1`~`b3` |
| `page`, `page_size` | 선택 | 기본 1, 3. 최대 100 |
| `sort` | 선택 | `helpful`(기본, 도움됨순) / `latest`(최신순) |

**응답**

```json
{
  "total": 65, "page": 1, "page_size": 3,
  "analysis_status": "ready", "last_published_at": "…",
  "counts": {
    "sentiment": { "positive": 45, "neutral": 3, "negative": 65, "info": 1 },
    "recommended": { "recommended": 40, "not_recommended": 25 }
  },
  "items": [{
    "review_id": "1234567891", "aspect_id": "control_combat", "sentiment": "negative",
    "bin_id": "b2",
    "text": "…", "evidence": [{ "text": "…", "start": 40, "end": 55 }],
    "playtime_at_review_minutes": 870, "created_at": "2026-11-20T21:03:00+09:00",
    "helpful_votes": 24, "steam_recommended": false
  }]
}
```

**`counts` (v0.3):** 필터 칩 옆 숫자에 쓴다.

- `counts.sentiment`: `sentiment`만 빼고 나머지 조건(속성, `recommended`, `bin_ids`)을 적용한 감성별 건수다. "전체" 칩은 `positive + neutral + negative`다.
- `counts.recommended`: `recommended`만 빼고 나머지 조건(속성, `sentiment`, `bin_ids`)을 적용한 추천·비추천 건수다.
- 예: "게임을 **추천한 사람**도 이 속성 평가 N건 중 M건은 아쉽다고 했어요" 문장은 `recommended=true&page_size=1`로 한 번 부르면 만들 수 있다.
  - M은 `counts.sentiment.negative`이다.
  - N은 `counts.sentiment`의 `positive + neutral + negative`이다.

**정렬:** 동점 순서까지 고정해서, 페이지를 넘길 때 중복이나 누락이 없게 한다.

- `helpful`: 도움됨 수 내림차순 → 작성 시각 최신순 → `review_id` 내림차순.
- `latest`: 작성 시각 최신순 → `review_id` 내림차순. 업데이트 이전·이후 구분선은 이 정렬일 때만 의미가 있다.
- 작성 시각은 Steam `timestamp_created`(처음 쓴 시각)이다.

**항목 필드**

| 필드 | 설명 |
|---|---|
| `sentiment` | `info`는 `sentiment=info`로 요청했을 때만 나온다. 한 리뷰가 같은 속성에 감성과 기타를 모두 가지면 항목이 2개다(감성 1, 기타 1) |
| `evidence` | 그 속성의 근거 구절 1~3개. 형식과 위치 규칙은 1-10 |
| `bin_id`, `playtime_at_review_minutes` | 작성 당시 플레이타임이 없는 리뷰는 둘 다 `null` |
| `steam_recommended` | 게임 추천 여부 |

**근거 구절 모음 ("리뷰에서는 이렇게 말해요"):** `sentiment=positive`(또는 `negative`), `sort=helpful`, `page_size=100`으로 받는다. 리뷰 1건당 구절 1개를 고르고 같은 구절을 지우는 표시 규칙은 FE가 적용한다.

**삭제 제안:** `max_playtime_exclusive`(입문 가이드 API와 함께), `topic_id`와 항목의 `topic_id`(세부 불만 요인은 해시태그로 대체).

### 3-5. GET /api/games/{app_id}/situations (v0.3 신규)

상황별 리뷰 묶음 3개와 리뷰 전부를 한 번에 준다. 묶음마다 최대 30건이라 페이지는 없다.

- **묶음 리뷰는 AI가 골라서 보낸다(`reviews_situations.json`). 백엔드는 고르지 않는다.**
- 백엔드가 하는 일은 최신순 정렬, `top_aspects` 세기, 근거 구절 위치 찾기뿐이다. `years_used`, `threshold_minutes`, `is_short`는 AI가 보낸 값을 그대로 준다.

```json
{
  "app_id": 1627720, "analysis_status": "ready", "last_published_at": "…",
  "groups": [{
    "situation_id": "beginner",
    "review_count": 30,
    "years_used": 2,
    "is_short": false,
    "threshold_minutes": null,
    "top_aspects": [
      { "aspect_id": "difficulty", "review_count": 11 },
      { "aspect_id": "control_combat", "review_count": 8 },
      { "aspect_id": "world", "review_count": 6 }
    ],
    "reviews": [{
      "review_id": "243407435",
      "text": "소울라이크 첫 입문작인데 패링 타이밍을 못 잡아서 환불했어요 …",
      "steam_recommended": false,
      "playtime_at_review_minutes": 84,
      "created_at": "2026-12-08T14:10:33+09:00",
      "helpful_votes": 0,
      "refunded": true,
      "situations": ["beginner", "refunded"],
      "aspects": [
        { "aspect_id": "difficulty", "sentiment": "negative",
          "evidence": [{ "text": "패링 타이밍을 못 잡아서 환불했어요", "start": 14, "end": 33 }] }
      ]
    }]
  }]
}
```

| `situation_id` | 화면 이름(예시) | 조건 (AI 확정) |
|---|---|---|
| `beginner` | 처음 시작한 사람의 리뷰 | 작성 당시 플레이타임 120분 미만 |
| `top_playtime` | 가장 오래 플레이한 사람의 리뷰 | 그 게임 한국어 리뷰 작성자 중 작성 당시 플레이타임 상위 1%. 기준 시간은 `threshold_minutes`(예: "194시간 이상 플레이한 유저") |
| `refunded` | 환불한 사람의 리뷰 | Steam 환불 표시가 있는 리뷰. 플레이타임과 무관 (2시간이 넘은 환불도 포함) |

**AI가 고르는 방법 (AI 명세 기준. 실데이터를 받은 뒤 AI 담당자와 다시 확인해서 고친다)**

1. 위 조건에 맞는 유효 리뷰 중 **최근 1년**에서 무작위로 30건을 뽑는다.
2. 모자라면 최근 1년은 전부 쓰고, 그 전 1년에서 모자란 만큼만 무작위로 채운다. 2년, 3년… 끝까지 넓힌다.
3. 끝까지 넓혀도 모자라면 있는 만큼 쓰고 `is_short: true`다.

- 실제로 넓힌 햇수는 묶음마다 `years_used`다(v0.3 추가). 묶음마다 다를 수 있다(예: 입문자 1년, 환불 4년). 화면 문구 예: "최근 {years_used}년 리뷰에서 골랐어요".
- 600건 통계 표본과 따로 뽑는다. 같은 리뷰가 양쪽에 있을 수 있다.
- `groups`는 `beginner`, `top_playtime`, `refunded` 순서로 3개이고, 기준 업데이트를 보여 줄 때(`reference_update.display`)만 4번째 `after_update`가 붙는다. 앞의 세 묶음 안 리뷰는 **무작위로 골라서 최신순으로 정렬**한 것이다.
  - "플레이타임이 가장 긴 순서로 골랐어요", "최신 리뷰 30건" 같은 설명은 맞지 않는다. 화면 설명 문구를 맞춰 주세요.
- `review_count`가 30보다 작을 수 있다. 무료 게임은 환불 묶음이 비어 있을 수 있다(`reviews: []`).
- `situations`: 이 리뷰가 속한 묶음 전부다. AI 요청에 따라 입문자 묶음의 환불 리뷰에는 "환불" 배지를 붙여 주세요.
- `top_aspects`: 그 묶음 리뷰 중 각 속성을 평가(긍정·보통·부정)한 리뷰 수 상위 3개다. 동점은 1-3 코드표 순서다. 평가가 하나도 없으면 `[]`이다.
- `aspects`: 하이라이트용 속성 라벨이다. `sentiment`에 `info`가 올 수 있다. 라벨이 없는 리뷰는 `[]`이다.
- 상황별 리뷰는 **어떤 통계에도 쓰지 않는다**(조건으로 골라낸 리뷰라 긍정률이 치우친다).
- **`after_update` (업데이트 이후에 쓴 리뷰, v0.3):** 앞의 세 묶음과 달리 **백엔드가 만든다.**
  - 통계 표본 리뷰 중 `reference_update.date`와 같거나 뒤에 쓴 리뷰를 최신순으로 최대 30건 담는다. 리뷰 항목 모양은 다른 묶음과 같고, `situations`는 `["after_update"]`다.
  - `years_used`는 통계 표본의 값(`stats_sample.years_used`), `threshold_minutes`는 `null`이다.
  - `review_count`는 담은 건수(최대 30)이고, 이후 리뷰 전체 수는 `reference_update.after_count`다.
  - `display`가 `false`이면 이 묶음은 응답에 없다. 탭도 숨겨 주세요.
  - 통계 표본에서 뽑은 리뷰라서 앞의 세 묶음과 달리 통계와 같은 리뷰 집단이다.
- `overall_only` / `not_analyzed`이면 `groups`는 `null`이다.

### 3-6. POST /api/games/{app_id}/update-requests

v0.2와 같다.

- 요청 본문은 없다.
- 새 요청이면 `201`로 `{ request_id, app_id, status: "pending", requested_at, is_duplicate: false }`를 준다.
- 같은 게임에 미완료 요청이 있으면 `200`으로 `is_duplicate: true`와 기존 요청의 `status`를 준다. `request_id`는 `null`이다(다른 사람의 요청 ID를 노출하지 않으려고).
  - FE는 "이 게임에 이미 접수된 요청이 있어요"와 현재 상태를 보여 준다.
  - 이 응답으로는 개별 상태를 추적하지 않는다(FE 답변 동의).
- 요청이 몰리면 429. 요청이 들어와도 수집이 자동으로 실행되지는 않는다.

### 3-7. 관리자

`GET /api/admin/game-updates`, `GET /api/admin/update-requests`는 v0.2와 같다. 실데이터에서는 값을 이렇게 채운다(제안).

- `last_collected_at`: AI가 보낸 수집 시각(`collected_at`).
- `last_published_at`: 백엔드가 반영한 시각.
- `last_new_review_count`: 데이터를 통째로 교체하므로, 직전 반영에 없던 `review_id` 수로 센다.

---

## 4. 협의 중인 것

| 항목 | 지금 동작 |
|---|---|
| 서비스 대상 게임 목록 (분석 전 게임을 어디까지 보여 줄지) | 내부 논의 중 |
| 기타(info) 리뷰를 화면에 보여 줄지 | API는 `sentiment=info`로 열어 둠. 실데이터 양을 보고 결정 |
| 추천 점수: 해당 없음 구분, 동점 처리 | 가중합 + 10건 표본 보정 (3-1, v0.3.2 결정). 해당 없음 구분은 안 함 |
| 장점·주의의 최소 긍정률·부정률 (60% 안) | 적용 안 함 (방향 조건만 적용, 3-2). 발표 후 개선 과제 |
| 대표 리뷰의 욕설(원문 유지 / 마스킹), 중복(유지 / 제거) | 원문 그대로, 중복 허용. 발표 후 개선 과제 |
| FE 문장(내 기준 결론·카드 4단계, 추천 이유, 상황별 결론)의 판정 숫자 기준 | FE 임시 기준 사용 |
| 기준 업데이트: 관리자가 날짜를 고치거나 끄는 기능(API 1개 추가, 우선순위·저장 방식) | 이후 최소 건수는 20건으로 확정(v0.3.2). 관리자 기능은 아직 없음 |
| 상황별 묶음을 고르는 규칙 (기간, 상위 1% 기준 시간의 계산 범위, 환불 리뷰를 모으는 방법) | AI 명세 기준으로 적어 둠. 실데이터를 받은 뒤 확정. API 필드는 바뀌지 않는다 |
| 업데이트 요청 후속 상태: 사용자 상태 조회 GET, 관리자 상태 변경 PATCH를 P0로 올릴지 (FE 제안) | P1로 둠 |
| 관리자 인증 | 공개 배포 전 |
