# DB·관리자 인증 확장 설계 (향후 계획)

작성 2026-12-15 · 대상: BE 담당자, 팀 협의용

> **이 문서는 설계안이다. 여기 나오는 DB, 테이블, 로그인, 새 API, 새 환경변수는 하나도 구현되지 않았다.**
> 지금 서비스는 JSON 파일만으로 동작한다. 1절이 현재 상태이고, 2절부터는 나중에 필요해지면 따를 계획이다.

---

## 1. 현재 상태 (구현된 것)

### 1-1. DB 없이 동작하는 이유

| 데이터 | 저장 위치 | 바뀌는 방식 |
|---|---|---|
| 게임 분석 결과 | `ai_data/{app_id}/*.json` (AI 담당자) | 파일 교체 후 서버 재시작 |
| 상점 정보, Steam 공지 | `backend/catalog/` | 스크립트로 갱신 후 서버 재시작 |
| 관리자 화면의 실행 기록 | real 모드에서는 AI 파일로 만든다(`real_data.game_update_records`). mock 모드에서는 `mocks/admin/game-updates.json` | 위와 같다 |
| **업데이트 요청** | 아래 1-2 | **API(POST)로 바뀌는 유일한 데이터** |

분석 결과는 읽기 전용이고, AI 담당자가 파일로 넘겨준다. 사용자 계정도 없다. 그래서 지금은 DB 없이도 충분하다.

### 1-2. 업데이트 요청 저장 (`backend/repository.py`)

| 모드 | 동작 |
|---|---|
| mock | `mocks/admin/update-requests.json`을 처음 한 번 메모리에 올리고, 새 요청을 메모리에만 더한다. 재시작하면 처음 상태로 돌아간다 |
| real | 빈 목록에서 시작한다. 요청을 받을 때마다 전체 목록을 `UPDATE_REQUESTS_FILE`(기본 `backend/data/update_requests.json`, Docker는 `/state/update_requests.json`)에 다시 쓴다. 재시작해도 남는다 |

요청 한 건의 모양은 다음과 같다(`backend/schemas/admin.py`의 `UpdateRequest`).

```json
{ "request_id": "UUID", "app_id": 1562700, "requested_at": "2026-12-15T12:37:46+09:00",
  "requester_type": "anonymous", "status": "pending" }
```

- `status`는 `pending`(접수), `progress`(처리 중), `done`(완료) 중 하나다. `pending`과 `progress`를 미처리로 본다.
- 같은 게임에 미처리 요청이 있으면 새로 만들지 않는다(`services/admin.py`). 응답의 `is_duplicate`가 `true`가 된다.
- **상태를 바꾸는 API는 없다.** 지금은 모든 요청이 `pending`으로 남는다.

### 1-3. 파일 저장의 한계

| 한계 | 영향 |
|---|---|
| 프로세스 메모리에 목록을 두고 파일 전체를 다시 쓴다 | 워커나 인스턴스가 2개 이상이면 목록이 어긋나고, 쓰기가 충돌한다. 그래서 워커 1개로 고정했다 |
| 파일에 잠금이 없다 | 단일 프로세스여서 지금은 문제가 없다 |
| 상태 변경 이력이 없다 | 누가 언제 처리했는지 남지 않는다 |
| 디스크를 유지하지 않는 클라우드 | 재배포할 때 요청이 사라진다 |
| 요청이 늘면 매번 전체를 다시 쓴다 | 지금은 게임 수(61건) 이하라서 문제가 없다 |

---

## 2. DB를 도입할 시점

아래 중 하나가 **실제로 필요해질 때** 도입한다. 지금은 해당하지 않는다.

- 관리자가 요청 상태를 바꾸는 기능(T-05)을 만들기로 했을 때. 이력이 필요해진다.
- 인스턴스를 2개 이상 띄워야 할 때. 동시 쓰기가 필요해진다.
- 디스크를 유지할 수 없는 클라우드를 골랐을 때.
- 관리자 계정을 여러 개 운영할 때.

분석 결과(ai_data)는 DB로 옮기지 않는다. 읽기 전용이고, 파일 단위로 교체하는 지금 구조가 더 단순하기 때문이다.

---

## 3. 코드에서 바꿀 곳

데이터 출처를 고르는 곳이 `backend/repository.py` 하나로 모여 있다. 그래서 바꿀 범위가 좁다.

| 위치 | 변경 |
|---|---|
| `repository.list_update_requests()` | 파일이나 메모리 대신 DB에서 조회한다. 돌려주는 모양(dict 목록)은 유지한다 |
| `repository.add_update_request()` | DB에 INSERT한다 |
| `repository.reset_update_requests()` | 테스트용이다. DB를 쓰면 테스트용 DB를 비우는 방식으로 바꾼다 |
| `services/admin.py` | **바꾸지 않는다.** repository 함수만 부르기 때문이다 |
| routers, schemas | 기존 API는 바꾸지 않는다. 상태 변경 같은 **새 기능**만 새 라우터로 추가한다 |
| `tests/test_real_mode.py` | 지금은 `UPDATE_REQUESTS_FILE`을 임시 파일로 바꿔서 실행한다. 이 부분을 테스트용 DB로 교체한다 |

- **기존 API의 URL과 응답 형식은 그대로 둔다.** 저장 위치만 바뀐다.
- 새 추상 계층(인터페이스 클래스 등)은 만들지 않는다. 지금의 함수 3개 안쪽만 바꾸면 충분하다.

---

## 4. 권장 테이블 (설계안)

```
admin_users 1 ──< update_requests.handled_by        (처리한 관리자, 선택)
admin_users 1 ──< update_request_events.changed_by
update_requests 1 ──< update_request_events          (상태 변경 이력)
dataset_releases                                    (게임별 데이터 반영 기록, app_id로 게임과 연결)
```

`app_id`는 외래키로 두지 않는다. 게임 정보가 DB가 아니라 JSON 파일에 있기 때문이다. 게임이 있는지는 지금처럼 API에서 `repository.get_game()`으로 확인한다(없으면 404).

### 4-1. `update_requests`: 사용자 업데이트 요청

| 컬럼 | 타입 | 제약·설명 |
|---|---|---|
| `request_id` | UUID (문자 36) | PK. 지금처럼 추측하기 어려운 값 |
| `app_id` | 정수 | NOT NULL, 인덱스 |
| `requested_at` | 시각(시간대 포함) | NOT NULL |
| `requester_type` | 문자 | NOT NULL. 지금은 `anonymous`뿐 |
| `status` | 문자 | NOT NULL. `pending`·`progress`·`done` 중 하나(CHECK) |
| `updated_at` | 시각 | 마지막 상태 변경 시각 |
| `handled_by` | 정수 | FK → `admin_users.id`, NULL 허용 |

**"게임당 미처리 요청 1건" 규칙**
- 지금은 코드에서 지킨다.
- DB로 옮기면 PostgreSQL은 부분 유니크 인덱스(`WHERE status IN ('pending','progress')`)로 강제할 수 있다.
- MariaDB는 부분 인덱스가 없다. 트랜잭션 안에서 확인하는 방식으로 지킨다.

### 4-2. `update_request_events`: 상태 변경 이력

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `id` | 정수 | PK |
| `request_id` | UUID | FK → `update_requests` |
| `from_status`, `to_status` | 문자 | 이전 상태와 바뀐 상태 |
| `changed_at` | 시각 | |
| `changed_by` | 정수 | FK → `admin_users.id` |
| `note` | 문자 | 선택 메모 |

### 4-3. `admin_users`: 관리자 계정

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `id` | 정수 | PK |
| `login_id` | 문자 | UNIQUE |
| `password_hash` | 문자 | 비밀번호 원문은 저장하지 않는다. argon2나 bcrypt 해시 |
| `role` | 문자 | 예: `admin`. 권한이 하나뿐이면 생략할 수 있다 |
| `is_active` | 불린 | 계정 비활성화용 |
| `created_at`, `last_login_at` | 시각 | |

### 4-4. `dataset_releases`: 데이터 반영 기록

관리자 API `GET /api/admin/game-updates`의 실행 기록(`recent_runs`: `run_at`, `result`, `new_review_count`, `error_summary`)을 대신할 테이블이다. 지금 real 모드는 AI 파일의 `collected_at`과 `stats_sample.population_count`로 "성공 1건"만 만든다.

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `id` | 정수 | PK |
| `app_id` | 정수 | 인덱스 |
| `run_at` | 시각 | 수집·분석 실행 시각 |
| `result` | 문자 | `success` / `failed` |
| `new_review_count` | 정수 | 실패면 0 |
| `error_summary` | 문자 | 성공이면 NULL |
| `collected_at`, `published_at` | 시각 | AI 파일의 수집 시각, 서비스 반영 시각 |
| `data_version` | 문자 | 반영한 데이터의 git 커밋 등 |

실패 기록을 채우려면 AI 쪽에서 실행 로그를 받아야 한다. 받을 방식은 아직 정하지 않았다.

---

## 5. 관리자 인증 (설계안)

**구현하지 않았다.** 공개 배포 전에 접근 제한이 필요하다는 점은 `docs/deploy.md` 8절에 있다.

1. **가장 작은 방법(DB 불필요)**: 관리자 API를 외부에서 못 들어오게 한다. 클라우드의 접근 제한, 프록시, IP 제한 등으로 `/api/admin/*`를 막는다. 코드는 바뀌지 않는다.
2. **로그인 도입**: `admin_users` 테이블과 로그인 API를 만든다.
   - FastAPI의 의존성(`Depends`)으로 관리자 라우터 전체에 권한 검사를 건다. 그러면 `routers/admin.py`의 각 함수는 바꾸지 않아도 된다.
   - 세션 쿠키나 토큰(JWT) 중 무엇을 쓸지는 FE와 함께 정한다.
   - 서명용 비밀값은 환경변수로 받는다. 코드와 git에 넣지 않는다.
3. 사용자용 API(조회, 업데이트 요청 POST)는 지금처럼 로그인 없이 둔다.

---

## 6. 도입 순서 (그때 할 일)

1. DB 종류를 정한다. 지금 규모에서 SQLite는 파일 하나로 시작할 수 있지만, 여러 인스턴스에는 맞지 않는다. MariaDB와 PostgreSQL은 별도 서버(또는 관리형 서비스)가 필요하다.
2. 접속 정보를 환경변수로 받는다(예: `DATABASE_URL`). 이 이름은 제안이고 아직 없다.
3. 테이블을 만든다(마이그레이션 도구 사용 여부도 함께 정한다).
4. `repository.py`의 함수 3개를 DB 버전으로 바꾼다. 기존 테스트와 API 응답 비교로 응답이 같은지 확인한다.
5. 기존 `update_requests.json`의 요청을 DB로 한 번 옮긴다.
6. 그다음에 상태 변경 API, 관리자 인증 같은 새 기능을 추가한다.
7. `docker-compose.yml`에 DB 서비스를 추가할지 정한다. 클라우드에서는 관리형 DB가 일반적이다.
