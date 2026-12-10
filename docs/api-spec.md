# SETUP API 명세 초안 v0.2

백엔드 → 프론트엔드·AI | 2026-12-06 (v0.2: 2026-12-10) | 기준: 감성분석 기준 v0.8, FE API 요구사항 v21, 화면 개편안(`개편된 화면.md`)

### 변경 이력

| 버전 | 날짜 | 변경 |
|---|---|---|
| v0.2 | 2026-12-10 | 화면 개편 반영 1차. ① 플레이타임 구간을 **리뷰 수 4등분(사분위)**으로 변경, 이상치 규칙 삭제 (3-5) ② `/analysis`에 전체·속성별 플레이타임 중앙값 추가 (3-5) ③ 장점·주의에 평가자 플레이타임 중앙값 추가, 가장 유용한 리뷰에 작성일 추가 (3-2) ④ `/reviews`에 `sort=latest`(최신순) 추가 (3-6). 모두 필드·값 추가라서 기존 요청과 응답 필드는 그대로 동작한다 (구간 경계 값만 바뀐다) |
| v0.1 | 2026-12-06 | 최초 작성 |

## 0. 문서 정보

- FE 요구사항 v21을 바탕으로, 그 뒤에 확정된 **감성분석 기준 v0.8**을 반영한 백엔드 명세 초안이다.
- v21은 감성분석 기준 v0.6.1을 참조해 작성되었다. 이 문서는 v21에서 **속성 체계와 라벨 관련 부분만 v0.8로 바꾸고**, 나머지 화면 요구사항은 최대한 그대로 받는다.
- 응답 예시의 숫자는 모두 가상 값이다.
- 화면별 요약은 `SETUP_FE_API.md`를 함께 본다. 두 문서가 다르면 이 문서가 기준이다.

| 표시 | 뜻 |
|---|---|
| **확정** | 팀 합의 또는 v0.8 기준에 이미 정해진 것 |
| **제안** | 백엔드 제안. 이견이 없으면 이대로 구현 |
| **협의** | 팀이 정해야 함. 정해질 때까지 구현을 보류하거나 임시값을 씀 |
| **AI 확인** | AI 분석 결과 JSON 형식이 와야 확정 |

---

## 1. 공통 규칙

### 1-1. 기본

| 항목 | 내용 | 수준 |
|---|---|---|
| 기본 경로 | `/api` | 제안 |
| 형식 | JSON, UTF-8 | 제안 |
| 개발 서버 | `http://localhost:8000` (FastAPI 자동 문서: `/docs`) | 제안 |
| CORS | 개발 중에는 FE 개발 서버 주소(예: `http://localhost:5173`)를 허용한다. 배포 주소는 배포 일정이 나오면 추가 | 제안 |

### 1-2. 식별자

| 대상 | 필드 | 타입 | 비고 | 수준 |
|---|---|---|---|---|
| 게임 | `app_id` | int | Steam AppID | 확정 (v21) |
| 리뷰 | `review_id` | **string** | Steam `recommendationid`. JS 숫자 정밀도 문제를 피하려고 문자열로 쓴다 | 확정 (v21) |
| 속성 | `aspect_id` | string | 아래 1-3의 v0.8 코드 | 제안 |
| 업데이트 요청 | `request_id` | string | 추측하기 어려운 UUID | 제안 |

### 1-3. 속성 (감성분석 기준 v0.8)

**API의 `aspect_id`는 v0.8 속성 코드를 그대로 쓴다.** AI 출력 = 저장 키 = API 값으로 맞춰서, 중간 변환표를 없앤다. (제안)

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

- 표시 이름과 범주는 v0.8을 따른다(확정). 범주 ID 영문명은 제안이다. 범주 ID를 `tech`로 쓰지 않은 것은 속성 `tech`와 겹치지 않게 하기 위해서다.
- 한줄평에 넣을 짧은 "문장용 이름"은 FE가 정한다(v21 1-1의 "문장용" 열).
- **`other`(그 외 요소)는 위 15개와 따로 다룬다.** 속성별 집계, 추천 점수, TOP 5, 입문 막대에는 넣지 않는다. 대상 이름은 백엔드에 저장만 하고, 화면 제공 여부는 추후 검토한다. (제안)
- 처음에는 FE가 이 표를 상수로 둔다. `GET /api/aspects`는 v21과 같이 P2로 둔다.

### 1-4. 감성 값

| AI 라벨 (v0.8) | API 값 | 평가 건수(분모)에 포함 | 수준 |
|---|---|---|---|
| 긍정 `+` | `positive` | 포함 | 확정 |
| 보통 `0` | `neutral` | 포함 | 확정 |
| 부정 `-` | `negative` | 포함 | 확정 |
| 기타 `i` (감성 없는 정보·팁) | `info` | **제외**. `info_count`로만 따로 센다 | 제안 |

- 라벨의 뜻은 v0.8에서 확정되었다. `+ - 0 i`는 사람 라벨링 가이드의 기록 기호이며, AI가 전달할 JSON에서 어떤 값으로 표현할지는 **AI 확인**이다. 어떤 값으로 오든 API 값은 위 표와 같다.
- v0.7.1의 `복합적`은 v0.8에서 없어졌다(`보통`에 흡수).
- 한 리뷰에서 같은 속성에 감성 평가와 기타(i)가 함께 있으면 감성 1건과 info 1건으로 각각 센다(라벨링 가이드 v0.8 6장). JSON에서 어떻게 표현할지는 AI 확인이다.
- 보조 태그(치터·현지화·DLC 등)와 `other`의 대상 이름은 백엔드에 저장하지만, P0 API에는 노출하지 않는다. 저장 구조는 AI 확인 뒤에 정한다. (제안)

### 1-5. 집계 규칙

| 규칙 | 내용 | 수준 |
|---|---|---|
| 세는 단위 | 리뷰 1개 × 속성 1개 = 1건 | 확정 (v0.8) |
| 평가 건수 | `evaluated_count = positive_count + neutral_count + negative_count` | 확정 (v21) |
| 비율 | 건수로 FE가 계산한다. `evaluated_count = 0`이면 비율은 null("평가 없음")이고 0%가 아니다 | 확정 (v21) |
| 부정률 분모 | 부정 ÷ 평가 건수. 리뷰 수로 나누지 않는다 | 제안 (AI 확인) |
| Steam 추천과 감성 | 별개 값이며 서로 바꿔 쓰지 않는다 | 확정 |
| 표본 부족 기준값 | 실제 분포를 본 뒤 정한다. 정해지기 전에는 v21 임시값(속성 10건, 패턴 구간당 20건)을 쓴다 | 협의 |

### 1-6. 단위와 형식

- 플레이타임: 분 단위 정수. 구간은 `min_minutes` 포함, `max_minutes_exclusive` 미포함. 마지막 구간의 상한은 `null`.
- 플레이타임 중앙값·사분위수: 일반적인 중앙값(값이 짝수 개면 가운데 두 값의 평균)과 사분위수(아래 3-5)를 구한 뒤, **분 단위 정수로 반올림**(0.5는 올림)한다. 대상이 0건이면 `null`이다. (제안)
- 날짜·시각: ISO 8601, KST(`2026-12-06T18:15:00+09:00`). 원본 Unix 초를 백엔드가 변환한다.
- 건수 필드는 `_count`로 끝나며 항상 숫자(0 포함)다.
- 목록 필드는 결과가 없어도 `[]`이다. 필드 값이 `null`이면 "아직 분석하지 않음" 또는 "해당 값 없음"이다.
- 분석 응답과 reviews 응답에는 `last_published_at`을 넣는다. 분석 결과가 아직 없는 게임은 `null`이다.
- **리뷰 수(`review_count`)는 분석이 끝난 리뷰 전체**를 센다. 속성 라벨이 하나도 없는 리뷰(`aspects: []`)도 정상 분석 결과이므로 포함한다. (제안)

### 1-7. 분석 진행 상태 `analysis_status` (v21 그대로)

| 값 | 뜻 |
|---|---|
| `ready` | 상세 분석까지 있음 |
| `overall_only` | 게임 전체 집계만 있음 |
| `not_analyzed` | 아직 분석하지 않음 (추천에서 제외, 검색 포함 여부는 협의) |

"일부만 완료" 상태는 v21에서도 협의 중이며, 이 명세에는 아직 없다.

**상태별 응답 (제안)** — 없는 게임만 404이고, 있는 게임은 모두 200으로 응답한다. 응답의 `analysis_status`를 보고 화면을 나눈다.

| API | `ready` | `overall_only` | `not_analyzed` |
|---|---|---|---|
| games | 전체 | 전체 | 기본 정보만. `strengths`·`cautions`·`helpful_reviews`·`last_published_at`은 `null` |
| recommendations | 포함 | 포함 | 제외 |
| beginner-guide, complaints, analysis | 전체 | 데이터 필드 `null` | 데이터 필드 `null` |
| reviews | 전체 | `total: 0, items: []` | `total: 0, items: []` |

beginner-guide·complaints·analysis·reviews 응답에도 `analysis_status`를 넣는다.

### 1-8. 페이지

- 요청: `page`(1부터), `page_size`(기본 3, 최대 50).
- 응답: `{ "total", "page", "page_size", "items": [] }`.
- 결과가 없으면 오류가 아니라 `total: 0, items: []`.
- 마지막 페이지를 넘는 `page`를 요청해도 오류가 아니다. `total`은 그대로 주고 `items: []`로 응답한다.

### 1-9. 오류 응답 (제안)

```json
{ "error": { "code": "GAME_NOT_FOUND", "message": "게임을 찾을 수 없어요." } }
```

| HTTP | code 예 | 상황 |
|---|---|---|
| 400 / 422 | `INVALID_PARAMETER` | 없는 aspect_id, 선호 속성 개수 오류, `bin_ids`와 `max_playtime_exclusive`를 같이 보냄 |
| 404 | `GAME_NOT_FOUND`, `REQUEST_NOT_FOUND` | 없는 게임·요청 |
| 401 / 403 | `UNAUTHORIZED` | 관리자 API (인증 도입 후) |
| 429 | `TOO_MANY_REQUESTS` | 업데이트 요청 남용 |
| 500 | `INTERNAL_ERROR` | 서버 오류 |

---

## 2. API 목록

| 우선 | Method | 경로 | 비고 |
|---|---|---|---|
| P0 | GET | `/api/recommendations` | 속성 ID만 v0.8로 바뀜 |
| P0 | GET | `/api/games/{app_id}` | |
| P0 | GET | `/api/games/{app_id}/beginner-guide` | 난이도 태그는 보류 |
| P0 | GET | `/api/games/{app_id}/complaints` | 세부 요인(topics)은 P1 |
| P0 | GET | `/api/games/{app_id}/analysis` | |
| P0 | GET | `/api/games/{app_id}/reviews` | |
| P0 | POST | `/api/games/{app_id}/update-requests` | |
| P0 | GET | `/api/admin/game-updates` | KPI를 응답에 포함 (제안) |
| P0 | GET | `/api/admin/update-requests` | |
| P1 | POST | `/api/admin/login` | 공개 배포면 P0 |
| P1 | GET | `/api/update-requests/{request_id}` | 상태 표시를 하면 P0 |
| P1 | PATCH | `/api/admin/update-requests/{request_id}` | 상태 표시를 하면 P0 |
| P2 | GET | `/api/aspects` | |
| P2 | GET | `/api/admin/game-updates/{app_id}/history` | |
| P2 | GET·POST | `/api/admin/me`, `/api/admin/logout` | |

경로와 우선순위는 v21을 그대로 받았다(16개). 추가하거나 뺀 API는 없다.

---

## 3. API 상세 (P0)

### 3-1. GET /api/recommendations

**요청**

| 파라미터 | 필수 | 설명 |
|---|---|---|
| `positive` | 필수 | 선호 속성 2개, 쉼표 구분, 순서 = 순위 (예: `story,control_combat`) |
| `negative` | 필수 | 비선호 속성 2개 (예: `tech,price`) |

- 개수가 2가 아니거나 없는 aspect_id면 422.
- 같은 속성을 선호와 비선호 양쪽에 고르는 경우: **협의**. 백엔드 제안은 선택 화면에서 막고 API는 422로 응답하는 것.

**응답**

```json
{
  "total": 6,
  "items": [{
    "app_id": 2707930, "rank": 2, "score": 81.6, "analysis_status": "ready",
    "last_published_at": "2026-12-04T18:15:00+09:00",
    "name_ko": "팔리아", "name_en": "Palia", "image_url": "https://…/header.jpg",
    "price": { "is_free": true, "amount": 0, "currency": "KRW" },
    "genres": ["힐링", "생활 시뮬레이션"], "play_modes": ["온라인 멀티"],
    "aspects": [
      { "aspect_id": "story", "positive_count": 532, "neutral_count": 28,
        "negative_count": 40, "evaluated_count": 600 }
    ]
  }]
}
```

- `aspects`에는 선택한 4개 속성이 모두 들어간다(게임 전체 집계).
- 점수를 낼 수 없으면 `rank`와 `score`가 `null`이다. 정렬은 순위가 있는 게임을 먼저 두고, 순위가 없는 게임을 뒤에 둔다. (제안)
- 점수 계산식, 결측·최소 건수, 동점 처리는 **협의**다. 정해지기 전에는 v21 3-1의 임시식을 쓴다.
- 평가 0건인 속성은 점수에 넣지 않는다(v21 3-1). 그다음 처리(가중치 재배분 / 순위 제외)는 **협의**다. 합의 전 임시 구현에서는 `rank`·`score`를 `null`로 둔다.
- **현재 임시 구현 (mock):** 선택 4속성 중 하나라도 평가 0건이면 `rank`·`score`는 `null`이다. 최소 평가 건수(1-5의 10건)는 아직 점수에 적용하지 않는다. `score`는 소수 첫째 자리로 반올림하고, 순위는 반올림 전 점수로 정한다. 동점이면 `app_id`가 작은 게임이 앞이다(v21 HTML과 같음). `rank`는 1부터 빈 번호 없이 매긴다.
- `aspects`의 순서는 선호1, 선호2, 비선호1, 비선호2이다.
- 함께 정해야 할 것: "평가 없음"과 "해당 없음"을 구분할지 여부. 예를 들어 비선호로 `multiplayer`를 고르면 싱글플레이 게임은 평가가 0건이라 순위에서 모두 빠질 수 있다. (v0.8 "남은 결정"의 해당 없음 표시와 같은 문제)

### 3-2. GET /api/games/{app_id}

```json
{
  "app_id": 2707930, "analysis_status": "ready",
  "last_published_at": "2026-12-04T18:15:00+09:00",
  "name_ko": "팔리아", "name_en": "Palia", "image_url": "https://…/header.jpg",
  "genres": ["힐링"], "play_modes": ["온라인 멀티"],
  "headline": "…", "description": "…",
  "price": { "is_free": true, "amount": 0, "currency": "KRW" },
  "korean_supported": true,
  "gamepad_support": true,
  "requirements": { "minimum": "…", "recommended": "…" },
  "strengths": [{
    "aspect_id": "art", "positive_count": 610, "evaluated_count": 700,
    "playtime_median_minutes": 2040,
    "summary": "…",
    "representative_review": {
      "review_id": "1234567890", "text": "…", "evidence": ["…"],
      "playtime_at_review_minutes": 84, "helpful_votes": 42
    }
  }],
  "cautions": [{ "aspect_id": "ui", "negative_count": 424, "evaluated_count": 700,
                 "playtime_median_minutes": 2700,
                 "summary": "…", "representative_review": { "…": "…" } }],
  "helpful_reviews": {
    "recommended": { "review_id": "…", "text": "…", "helpful_votes": 120, "playtime_at_review_minutes": 600,
                     "created_at": "2026-11-20T21:03:00+09:00" },
    "not_recommended": null
  }
}
```

- `playtime_median_minutes` (v0.2): 그 속성을 **평가한 리뷰 전체**(긍정·보통·부정, `info` 제외)의 작성 당시 플레이타임 중앙값. 장점이라도 긍정 평가자만 세지 않는다. 값은 3-5 `/analysis`의 같은 속성 `playtime_median_minutes`와 같다. (결정 2026-12-10)
- `helpful_reviews`의 `created_at` (v0.2): 리뷰 작성 시각(Steam `timestamp_created`). 화면의 작성일·패치 이전 표시에 쓴다.

- `korean_supported`: 한국어 지원 여부(true/false) **하나만** 준다. Steam 상점의 지원 언어에 한국어가 있으면(인터페이스·자막·음성 중 하나라도) `true`다. 인터페이스·자막·음성을 나눈 값은 주지 않는다. v20 HTML도 지원 여부만 보여 준다. (BE 결정)
- `headline`과 `description`은 LLM으로 미리 생성해 저장한 문장이다. 생성 흐름은 AI와 협의한다.
- 게임 기본 정보(이름·이미지·가격·장르·플레이 방식·사양·지원 언어)는 **AI 수집 단계에서 전달받는 방향으로 확인 중**이다. 장르 표기(Steam 장르를 그대로 쓸지, 예: "힐링")와 사양 형식도 함께 확인한다. (AI 확인)
- 장점·주의 선정 기준과 `summary` 문구를 만드는 주체는 **협의**다. 정해지기 전에는 v21 임시 규칙을 쓴다.
  - **현재 임시 규칙 (mock):** 주의 = complaints 순위의 앞 3개(부정률 순, 평가 10건 이상). 장점 = 주의에 없는 속성 중 긍정률 상위 3개(평가 10건 이상). 동점은 둘 다 평가 건수 많은 순 → `aspect_id` 순이다. 최소 긍정률·부정률은 아직 적용하지 않아서, 긍정률이 50% 미만인 속성도 장점이 될 수 있다(예: 배틀그라운드 `difficulty` 44%).
- `representative_review`와 `helpful_reviews`의 각 항목은 해당 리뷰가 없으면 `null`이다.
- **리뷰 선정 규칙 (확정, 사람이 고르지 않음):** `helpful_reviews`(추천·비추천 각 1건)와 `representative_review`(그 속성에 긍정 또는 부정 라벨이 붙은 리뷰 중 1건)는 같은 규칙으로 고른다. mock과 실데이터가 같은 코드(`backend/services/review_selection.py`)를 쓴다.
  1. Steam 도움됨 수(`votes_up`)가 많은 순
  2. 명확하게 쓸 수 없는 리뷰만 뺀다: 빈 리뷰(마크업·공백뿐), 중복 리뷰(같은 게임에 같은 내용이면 가장 먼저 쓴 1건만 남김), 링크가 있는 스팸·광고. 삭제된 리뷰는 수집 데이터에 오지 않는다.
  3. 욕설이 있다는 이유만으로는 빼지 않는다.
  4. 남은 리뷰 중 도움됨 수가 가장 많은 1건. 동률이면 최신 리뷰, 그래도 같으면 `review_id`가 큰 쪽.
  - 그래서 대표 리뷰는 같은 속성·감성으로 `/reviews`를 열었을 때의 첫 리뷰와 같다(3-6 정렬과 같은 순서).
- 분석 상태별 응답은 1-7을 따른다. 없는 게임은 404를 반환한다.

### 3-3. GET /api/games/{app_id}/beginner-guide

범위: 리뷰 작성 당시 플레이타임 120분 미만.

```json
{
  "app_id": 2707930, "analysis_status": "ready", "last_published_at": "…",
  "max_playtime_exclusive": 120,
  "review_count": 324,
  "aspects": [
    { "aspect_id": "control_combat", "positive_count": 40, "neutral_count": 5,
      "negative_count": 12, "evaluated_count": 57, "info_count": 2 }
  ],
  "difficulty_tags": null
}
```

- `aspects`는 15개를 항상 보낸다(0건 포함).
- `review_count`는 120분 미만 범위에서 분석이 끝난 리뷰 수다(1-6).
- `fun`(게임플레이·재미)이 v0.8에서 삭제되어, 입문 "초반 플레이 재미" 카드에 쓸 데이터가 없다. 대신 입문 구간의 Steam 추천 비율을 쓰기로 하면 이 응답에 필드를 추가한다. (FE 확인)
- `difficulty_tags`: v0.8에는 난이도 체감 태그(쉬움·적절·어려움)가 없다. AI가 태그를 유지하기로 하면 v21 3-3 구조로 채우고, 그렇지 않으면 `null`로 둔다(체감 난이도 차트 숨김). (AI 확인)

### 3-4. GET /api/games/{app_id}/complaints

```json
{
  "app_id": 2707930, "analysis_status": "ready", "last_published_at": "…",
  "top": [
    { "rank": 1, "aspect_id": "tech", "negative_count": 595,
      "evaluated_count": 1400, "topics": null }
  ]
}
```

- 부정률 순으로 최대 5개를 보낸다. 최소 평가 건수에 못 미치는 속성은 뺀다. 동점은 평가 건수가 많은 순, 그다음 aspect_id 순으로 정한다. (제안)
- `topics`(세부 불만 요인)는 P1이며 현재는 항상 `null`이다. 그동안 FE는 v21에서 제안한 대체 조회(reviews에 `sentiment=negative`)를 쓴다.
- 세부 요인을 도입하면 쓸 topic_id 예약값은 `etc`(상위 3개 밖의 합)와 `unclassified`(미분류)다. **`other`는 쓰지 않는다**. v0.8에서 `other`가 속성 이름이기 때문이다. (제안)

### 3-5. GET /api/games/{app_id}/analysis

```json
{
  "app_id": 2707930, "analysis_status": "ready", "last_published_at": "…",
  "playtime_median_minutes": 1500,
  "bins": [
    { "bin_id": "b1", "min_minutes": 0, "max_minutes_exclusive": 480, "review_count": 150 },
    { "bin_id": "b2", "min_minutes": 480, "max_minutes_exclusive": 1500, "review_count": 150 },
    { "bin_id": "b3", "min_minutes": 1500, "max_minutes_exclusive": 4200, "review_count": 150 },
    { "bin_id": "b4", "min_minutes": 4200, "max_minutes_exclusive": null, "review_count": 150 }
  ],
  "aspects": [{
    "aspect_id": "tech",
    "playtime_median_minutes": 1620,
    "overall": { "positive_count": 60, "neutral_count": 20, "negative_count": 59,
                 "evaluated_count": 139, "info_count": 2 },
    "bins": [
      { "bin_id": "b1", "positive_count": 17, "neutral_count": 6,
        "negative_count": 8, "evaluated_count": 31, "info_count": 0 }
    ]
  }]
}
```

- 구간은 항상 4개를 보낸다. 구간 이름(label)은 FE가 경계값으로 만들므로 응답에 넣지 않는다(v21 3-5).
- **구간 방식: 리뷰 수 4등분(사분위).** (결정 2026-12-10. v0.1의 시간 범위 4등분과 이상치 1% 규칙은 없앴다)
  1. 대상: 게임별 **통계용 표본**(최근 1년 리뷰 중 무작위 600건)의 리뷰 전체. 속성 라벨이 없는 리뷰(`aspects: []`)도 포함한다. 1-6의 `review_count`와 같은 집단이다.
  2. 작성 당시 플레이타임의 1·2·3사분위수 Q1·Q2·Q3을 구해 분 단위로 반올림한다. 계산식은 Excel `QUARTILE.INC`, numpy 기본값과 같은 방식(Python `statistics.quantiles(method="inclusive")`)이다.
  3. 구간: `b1` = [0, Q1), `b2` = [Q1, Q2), `b3` = [Q2, Q3), `b4` = [Q3, 상한 없음).
- 그래서 구간마다 리뷰 수가 거의 같다. 같은 플레이타임 값이 경계에 몰려 있으면 조금 달라질 수 있다. 값이 많이 겹치면 경계가 같아져서(`min_minutes == max_minutes_exclusive`) 빈 구간이 생길 수 있다. 그래도 구간은 항상 4개를 보낸다.
- **Q2는 전체 중앙값(`playtime_median_minutes`)과 같다.** 그래서 `b1+b2`는 "중앙값 미만", `b3+b4`는 "중앙값 이상" 집단이다. 상세 분석의 "중앙값 기준 두 집단 비교"는 이 두 묶음의 건수를 더해 FE가 계산한다(새 API 없음).
- 같은 플레이타임 값은 한 구간에만 들어간다(구간은 `[min, max)`).
- 구간 경계는 분석을 반영할 때 확정하고 리뷰마다 `bin_id`를 저장한다. 그래서 `/analysis`와 `/reviews`는 항상 같은 구간 기준을 쓴다.
- **mock 주의:** 지금 mock의 실제 게임(578080·1627720)은 600건 표본이 아니라 더미 데이터 전체(480·408건, 플레이타임×추천 여부로 층화 추출한 샘플)를 표본으로 보고 계산한다. 그래서 경계 값은 실제 서비스와 다르다. 구조와 계산 방식만 같다.
- **협의(BE+AI):** 600건 표본을 뽑는 방법과 시점(AI 수집 단계), 플레이타임 결측 처리, 수집·보관 기간.
- 평가 패턴은 FE가 계산한다(v21 제안을 받음).

**플레이타임 중앙값 (v0.2)**

| 필드 | 대상 | 0건이면 |
|---|---|---|
| `playtime_median_minutes` (최상위) | 표본의 리뷰 전체 (구간 산정과 같은 집단) | `null` (`ready`이면 실제로는 생기지 않음) |
| `aspects[].playtime_median_minutes` | 그 속성을 **평가한 리뷰 전체**: 긍정·보통·부정. `info`만 있는 리뷰는 넣지 않는다 (결정 2026-12-10) | `null` |

- 속성별 값은 같은 속성의 `/reviews` 항목 전체(`sentiment` 없이 조회)의 `playtime_at_review_minutes` 중앙값과 같다.
- `overall_only` / `not_analyzed`이면 `bins`·`aspects`처럼 `playtime_median_minutes`도 `null`이다.

### 3-6. GET /api/games/{app_id}/reviews

**요청**

| 파라미터 | 필수 | 설명 |
|---|---|---|
| `aspect_id` | 필수 | 15개 중 하나 |
| `sentiment` | 선택 | `positive` / `neutral` / `negative`. 생략하면 이 셋 전체 (`info`는 제외) |
| `bin_ids` | 선택 | `b1,b3`처럼 쉼표로 구분하며, 목록 안은 "또는" |
| `max_playtime_exclusive` | 선택 | 입문 범위 조회용으로 `120`만 허용한다. `bin_ids`와 같이 보내면 422 |
| `topic_id` | 선택 | P1 |
| `page`, `page_size` | 선택 | 기본 1, 3 |
| `sort` | 선택 | `helpful`(기본, 도움됨순) / `latest`(최신순, v0.2) |

**응답**

```json
{
  "total": 280, "page": 1, "page_size": 3,
  "analysis_status": "ready", "last_published_at": "…",
  "items": [{
    "review_id": "1234567891", "aspect_id": "tech", "sentiment": "negative",
    "topic_id": null, "bin_id": "b2",
    "text": "…", "evidence": ["…"],
    "playtime_at_review_minutes": 870, "created_at": "2026-11-20T21:03:00+09:00",
    "helpful_votes": 24, "steam_recommended": false
  }]
}
```

- `total`은 같은 조건의 집계 건수와 같다.
- 정렬: 동점 순서까지 고정해서 페이지를 넘길 때 같은 리뷰가 두 번 나오거나 빠지지 않게 한다.
  - `helpful`(기본): 도움됨 수 내림차순 → 작성 시각 최신순 → `review_id` 내림차순. 3-2의 리뷰 선정 규칙과 같은 순서다.
  - `latest` (v0.2): 작성 시각 최신순 → `review_id` 내림차순. 게임 홈의 리뷰 패널은 이 정렬을 기본으로 쓴다(결정 2026-12-10). 패치 이전 구분선은 이 정렬일 때만 의미가 있다.
  - API의 기본값을 `helpful`로 둔 이유: "대표 리뷰 = 같은 조건 `/reviews`의 첫 항목" 규칙(3-2)과 기존 화면이 기본값에 기대고 있다. 최신순이 필요한 화면은 `sort=latest`를 보낸다.
- 정렬에 쓰는 작성 시각은 지금처럼 Steam `timestamp_created`(처음 쓴 시각, 응답의 `created_at`)이다. 패치 이전 판정에 수정 시각(`timestamp_updated`)을 쓸지는 기준 업데이트 날짜와 함께 **협의**한다.
- 항목 1개 = 리뷰 1개 × 속성 1개이다. `evidence`는 그 속성 항목의 근거 구절 배열이다. 라벨링 가이드 기준으로는 속성 항목 하나당 최대 3개, 30자 이내인데, AI 출력에도 같은 제한이 있는지는 AI 확인이 필요하다.
- `bin_id`는 플레이타임 결측 리뷰를 구간에서 제외하기로 하면 `null`일 수 있다(결측 처리는 3-5 협의).
- `text`에는 Steam 마크업(`[h2]`, `[b]`, `[spoiler]`)과 줄바꿈이 원문 그대로 들어 있다. 마크업을 누가 처리할지는 **FE 확인**이다.
- 근거 구절은 원문과 공백이 조금 다를 수 있어서(v0.7.1 기준 "공백만 정규화"), FE가 단순 문자열 검색으로 찾으면 하이라이트가 실패할 수 있다. 필요하면 백엔드가 원문 안의 위치(`start`, `end`)를 계산해 함께 준다. (FE 확인)

### 3-7. POST /api/games/{app_id}/update-requests

- 요청 본문: 없음.
- 응답 `201`:

```json
{ "request_id": "3f2b…", "app_id": 2707930, "status": "pending",
  "requested_at": "2026-12-06T15:00:00+09:00", "is_duplicate": false }
```

- 같은 게임에 이미 미완료(`pending`·`progress`) 요청이 있으면 새로 만들지 않고 `200`으로 응답한다. 이때 `is_duplicate: true`, 기존 요청의 `status`를 주고 `request_id`는 `null`로 둔다. 다른 사람의 요청 ID를 노출하지 않기 위해서다(v21 3-6). (제안)
- 짧은 시간에 요청이 몰리면 429를 반환한다(기준은 백엔드가 정함).
- 요청을 받아도 수집·분석이 자동으로 실행되지는 않는다(v21과 같음).

### 3-8. 관리자

**GET /api/admin/game-updates** (`q`, `result=success|failed` 필터)

```json
{
  "kpi": { "managed_game_count": 6, "failed_game_count": 1, "open_request_count": 3 },
  "items": [{
    "app_id": 2707930, "name_ko": "팔리아",
    "last_collected_at": "…", "last_published_at": "…",
    "last_new_review_count": 120, "last_run_result": "success",
    "open_request_count": 1,
    "recent_runs": [{ "run_at": "…", "result": "success", "new_review_count": 120, "error_summary": null }]
  }]
}
```

- KPI는 검색·필터와 관계없이 전체 기준으로 백엔드가 계산해서 응답에 넣는다. (제안)
- `q`는 게임 이름(한·영) 일부 또는 `app_id` 전체로 찾는다. 목록은 `app_id` 순이다.
- `open_request_count`(게임별)는 같은 게임의 미처리 요청을 막기 때문에(3-7) 지금은 0 또는 1이다.
- `last_collected_at`은 마지막으로 수집에 **성공**한 시각이다. 실행이 실패해도 이전 성공 시각과 `last_published_at`을 유지한다(v21 3-6). 한 번도 실행하지 않은 게임은 `last_collected_at: null`, `last_run_result: null`, `last_new_review_count: 0`, `recent_runs: []`이다.
- `recent_runs`는 최신순 최대 3건이다. 실패한 실행은 `new_review_count: 0`이고 `error_summary`에 사유가 있다.
- 수집 시각과 실행 결과(성공·실패)는 AI 수집 단계에서 전달받아야 채울 수 있다. 전달 방식은 **AI 확인**이다. 확인 전까지는 백엔드가 데이터를 반영한 기록만 보여 준다.

**GET /api/admin/update-requests** (`q`, `status=pending|progress|done`, `page`, `page_size`)

```json
{ "total": 12, "page": 1, "page_size": 10,
  "items": [{ "request_id": "…", "app_id": 2707930, "name_ko": "팔리아",
              "requested_at": "…", "requester_type": "anonymous", "status": "pending" }] }
```

- `requester_type`: 사용자 로그인이 없으므로 현재 값은 `anonymous` 하나다.
- 정렬은 요청 시각 최신순이다. `page_size` 기본값은 10이다(1-8의 기본값 3과 다름).
- **mock 동작:** POST로 만든 요청은 서버 메모리에만 저장되므로 서버를 다시 켜면 처음 목록으로 돌아간다.
- 인증: 개발 단계에서는 인증 없이 열어 두고, 공개 배포 전에 관리자 API 자체에서 권한을 검사한다. (협의)

---

## 부록 A. v21 속성 ID → v0.8 대응 (FE 화면 수정용)

**데이터 변환표가 아니다.** v0.8은 속성을 다시 짰기 때문에 기존 라벨을 이 표로 옮겨 쓸 수 없다. FE 상수와 화면을 바꿀 때만 참고한다.

| v21 ID | v0.8 | 비고 |
|---|---|---|
| `fun` | **삭제** | 대상 없는 총평은 라벨을 붙이지 않고 Steam 추천 여부로 대신한다 |
| `control` | `control_combat` | 전투 경험까지 포함 |
| `difficulty` | `difficulty` | |
| `balance` | `balance` | 매칭 공정성 → multiplayer, 과금 유불리 → price |
| `npc_ai` | **삭제** | 대상에 따라 control_combat / world / rules / tech로 보낸다 |
| `content_variety` | `content` | |
| `story` | `story` | |
| `creativity` | **삭제** | 대상에 따라 해당 속성으로 보낸다 |
| `art` | `art` | |
| `sound` | `sound` | |
| `performance` | `tech` | |
| `ui_ux` | `ui` | 번역 품질 포함 |
| `localization` | **삭제** | 지원 여부는 스토어 정보, 번역 품질은 ui |
| `live_ops` | `ops` | |
| `price` | `price` | |
| (없음) | `rules`, `progression`, `world`, `multiplayer` | 신규 |
| (없음) | `other` | 15개와 별도. 집계·추천에서 제외 |
