# Mock 서버 이용 안내

백엔드 → 프론트엔드 | 2026-12-07

이 문서는 **지금 바로 연동해서 쓸 수 있는 mock 서버**의 실행 방법과 데이터 구성을 안내해요. API별 필드 이름·타입 같은 상세 명세는 `api-spec.md`를 기준으로 봐 주세요. 화면별로 어떤 API를 쓰는지는 `SETUP_FE_API.md`를 봐 주세요. 이 문서는 "지금 떠 있는 mock 서버로 무엇을 어떻게 확인할 수 있는가"에 집중해요.

---

## 1. 서버 실행

```bash
cd steam-review-analyzer
pip install -r requirements.txt
uvicorn backend.main:app --reload
```

- 기본 주소: `http://localhost:8000`
- API 문서(Swagger): `http://localhost:8000/docs` — 여기서 바로 요청을 날려 보고 응답 모양을 확인할 수 있어요.
- CORS: 기본으로 `http://localhost:5173`(Vite 기본 포트)을 허용해요. 다른 포트를 쓰면 서버를 켤 때 환경변수로 추가해 주세요.
  ```bash
  CORS_ORIGINS="http://localhost:5173,http://localhost:3000" uvicorn backend.main:app --reload
  ```
- 지금은 항상 mock 모드예요(`DATA_MODE=mock`, 기본값). 실데이터 모드는 아직 없어요.

---

## 2. API 목록 (전부 mock으로 응답)

| Method | 경로 | 비고 |
|---|---|---|
| GET | `/api/recommendations` | 선호 2·비선호 2 필수 |
| GET | `/api/games/{app_id}` | |
| GET | `/api/games/{app_id}/beginner-guide` | |
| GET | `/api/games/{app_id}/complaints` | |
| GET | `/api/games/{app_id}/analysis` | |
| GET | `/api/games/{app_id}/reviews` | `aspect_id` 필수 |
| POST | `/api/games/{app_id}/update-requests` | |
| GET | `/api/admin/game-updates` | |
| GET | `/api/admin/update-requests` | |

아직 없는 것: `/api/admin/login`, `/api/update-requests/{request_id}`(요청 상태 단건 조회), `PATCH /api/admin/update-requests/{request_id}`, `/api/aspects`, `/api/admin/game-updates/{app_id}/history` 등 P1·P2 API. 관리자 API는 지금 **인증 없이** 열려 있어요(개발 단계).

---

## 3. Mock 게임 목록 (7개)

`app_id`로 구분해요. `[테스트]`가 붙은 이름은 화면 확인용 가상 게임이에요.

| app_id | 이름 | analysis_status | 용도 |
|---|---|---|---|
| **578080** | 배틀그라운드 | ready | 실제 더미 리뷰(480건) |
| **1627720** | P의 거짓 | ready | 실제 더미 리뷰(408건) |
| 9999001 | [테스트] 전체 집계만 있는 게임 | overall_only | "상세 분석 준비 중" 화면 |
| 9999002 | [테스트] 아직 분석하지 않은 게임 | not_analyzed | "분석 전" 화면, 추천 목록에서 제외 |
| 9999003 | [테스트] 패턴 확인용 액션 게임 | ready | 평가 패턴 5종 + 입문 한줄평 전체 단계 |
| 9999004 | [테스트] 협동 생존 게임 | ready | 추천 순위 비교용 ① |
| 9999005 | [테스트] 스토리 어드벤처 게임 | ready | 추천 순위 비교용 ② |

### 왜 이렇게 구성했는지

578080·1627720의 실제 더미 리뷰(reference_v08, 888건)만으로는 **입문 가이드(120분 미만)와 플레이타임 구간별 표본이 너무 작아서**, 입문 한줄평·평가 패턴이 거의 전부 "판단 보류"로만 나와요. 그래서 정상 화면(한줄평 문장, 패턴 카드, 추천 순위 비교)을 확인할 수 있도록 **건수를 넉넉하게 설계한 가짜 ready 게임 3개**를 추가했어요. 가짜 리뷰도 실제 리뷰와 같은 형식(reference_v08 서비스 레코드)으로 만들었고, 같은 집계 코드로 처리해서 API 응답 구조는 실제 게임과 완전히 같아요.

### 9999001 / 9999002 — 상태별 화면 확인용

| app_id | games 응답 | beginner-guide / complaints / analysis | reviews |
|---|---|---|---|
| 9999001 (overall_only) | 전체 필드(장점·주의·대표 리뷰 포함) | 데이터 필드 `null` | `total: 0, items: []` |
| 9999002 (not_analyzed) | 기본 정보만, 분석 필드 `null` | 데이터 필드 `null` | `total: 0, items: []` |

9999002는 **추천 목록(`/api/recommendations`)에서 빠져요.**

### 9999003 — 평가 패턴 5종 + 입문 한줄평 전체 단계 확인용

플레이타임 구간당 평가 50건으로 설계해서, 반올림 여부와 관계없이 판정이 흔들리지 않아요.

**평가 패턴** (`/analysis`, 속성별 4구간 긍정률·부정률)

| 속성 | 패턴 |
|---|---|
| `art` | 모든 구간에서 긍정적 (긍정률 82~88%) |
| `tech` | 모든 구간에서 부정률이 높음 (58~66%) |
| `content` | 인접 구간 차이가 큼 (b2→b3에서 32%p 하락) |
| `progression` | 중간 구간에서 긍정률이 낮음 |
| `story` | 일정한 방향으로 증가 (50%→74%) |
| `difficulty` | 패턴 없음 (조건을 채우는 패턴이 없음) |
| `sound` | 판정 보류 (b4 구간 평가 12건 < 20건) |

**입문 한줄평** (`/beginner-guide`, 120분 미만)

| 속성 | 단계 | 비고 |
|---|---|---|
| `control_combat`, `art` | 높음 (선호 기준 긍정률 80%) | |
| `content` | 중간 (긍정률 60%) | |
| `story` | 낮음 (긍정률 40%) | |
| `tech` | 높음 (비선호 기준 부정률 45%) | |
| `ui` | 중간 (부정률 30%) | |
| `price` | 낮음 (부정률 8%) | |
| `difficulty`, `progression` | 판단 보류 | 평가 10건 미만 |
| `sound`, `multiplayer`, `ops` | 평가 없음 | 평가 0건 |

**추천 순위:** 싱글플레이 게임으로 설계해서 `multiplayer`를 비선호로 고르면 평가가 0건이라 이 게임은 `rank: null`이 돼요(추천 순위 결측 화면 확인용).

### 9999004 / 9999005 — 추천 순위 비교용

성향이 서로 다르게 설계했어요. 선호·비선호 조합에 따라 순위가 바뀌는 걸 확인할 수 있어요.

| app_id | 강한 속성 | 약한 속성 |
|---|---|---|
| 9999004 협동 생존 게임 | 콘텐츠, 맵·월드, 가격 | 최적화·버그, 업데이트·운영 |
| 9999005 스토리 어드벤처 게임 | 스토리, 그래픽, 사운드 | 가격 |

예: `positive=story,art&negative=tech,price`로 조회하면 스토리 어드벤처 게임이 1위, 배틀그라운드·9999002는 순위에서 제외돼요.

---

## 4. 업데이트 요청(`POST /api/games/{app_id}/update-requests`) — 메모리 저장 주의

업데이트 요청은 파일이 아니라 **서버 메모리**에 저장돼요. 그래서:

- POST로 만든 요청은 바로 `/api/admin/update-requests` 목록과 `/api/admin/game-updates`의 KPI(`open_request_count`)에 반영돼요.
- **서버를 다시 켜면(코드 변경으로 `--reload`가 재시작하는 경우 포함) 요청 목록이 시작 상태로 돌아가요.**

### 시작 상태 (서버를 막 켰을 때)

| app_id | 상태 |
|---|---|
| 578080, 1627720, 9999002 | 미처리 요청 있음(pending/progress) → POST하면 **200 + 중복 응답**(`is_duplicate: true`, `request_id: null`) |
| 9999001, 9999003, 9999004, 9999005 | 미처리 요청 없음 → POST하면 **201 + 새 요청** |

같은 게임에 미처리 요청이 있으면 새로 만들지 않고, 다른 사람의 `request_id`를 노출하지 않기 위해 중복 응답에서는 `request_id`를 `null`로 줘요.

---

## 5. 알아 두면 좋은 공통 규칙

- **건수는 항상 숫자(0 포함), 비율은 평가 0건이면 `null`.** 비율은 프론트에서 건수로 계산해요.
- **`[]`와 `null`은 다른 뜻이에요.** `[]`는 "결과가 없음", `null`은 "아직 분석하지 않음"이에요. (예: `topics: []`는 세부 요인이 없다는 뜻, `topics: null`은 세부 요인 분석 자체를 아직 안 했다는 뜻)
- **`analysis_status`가 `ready`가 아니면** beginner-guide·complaints·analysis의 데이터 필드가 `null`, reviews는 `total: 0, items: []`예요.
- **없는 게임은 404**, 그 외 상태는 모두 200이에요.
- **오류 응답 형식:** `{ "error": { "code": "...", "message": "..." } }`
- **리뷰 정렬:** 도움됨 수 많은 순 → 작성 시각 최신순 → `review_id` 큰 순으로 고정이에요. 페이지를 넘겨도 중복·누락이 없어요.
- **"가장 유용한 리뷰"·"대표 리뷰" 선정은 사람이 고르지 않고 규칙으로 골라요.** 도움됨 수가 가장 많은 순이고, 욕설이 있다는 이유만으로는 빼지 않아요(빈 리뷰·중복·스팸만 제외). 그래서 대표 리뷰는 같은 속성·감성으로 `/reviews`를 열었을 때 첫 리뷰와 항상 같아요.
- **장점(`strengths`)·주의(`cautions`)는 임시 규칙으로 골라요.** 주의 = 불만 순위(부정률) 앞 3개, 장점 = 주의에 없는 속성 중 긍정률 앞 3개(둘 다 평가 10건 이상). 아직 최소 비율 기준이 없어서, 배틀그라운드의 `difficulty`(긍정률 44%)처럼 절반이 안 되는 속성도 장점으로 뽑힐 수 있어요. 이 기준은 팀이 아직 협의 중이에요.

---

## 6. 빠르게 확인해 보는 법

```bash
# Swagger에서 바로 테스트
open http://localhost:8000/docs

# curl 예시
curl "http://localhost:8000/api/games/578080"
curl "http://localhost:8000/api/games/9999003/analysis"
curl "http://localhost:8000/api/recommendations?positive=story,art&negative=tech,price"
curl "http://localhost:8000/api/games/9999003/reviews?aspect_id=tech&sentiment=negative&bin_ids=b2,b3"
curl -X POST "http://localhost:8000/api/games/9999001/update-requests"
curl "http://localhost:8000/api/admin/game-updates"
```

백엔드 쪽 테스트(mock이 명세와 맞는지, API가 명세대로 응답하는지)는 저장소 최상위에서:

```bash
pytest
```

---

## 7. 질문 있으면

- API 필드·구조 질문: `api-spec.md`
- "이 화면엔 어떤 API를 쓰나요": `SETUP_FE_API.md`
- 이 mock의 임시 규칙(점수식, 장점·주의, 플레이타임 구간 산정 등)이 팀 협의로 바뀌면 이 문서와 `api-spec.md`를 같이 업데이트할게요.
