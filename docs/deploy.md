# 백엔드 실행·배포 안내

작성 2026-12-15 · 대상: BE 담당자, FE 담당자(7절), AI 담당자(5절)

이 문서는 **지금 저장소에 구현된 것**만 설명한다. 아직 하지 않은 일은 9절에 모아 두었다.

---

## 1. 한눈에 보기

| 항목 | 현재 상태 |
|---|---|
| 서버 | FastAPI 앱 `backend.main:app`. uvicorn으로 실행한다 |
| 데이터 모드 | `DATA_MODE=mock`(기본) / `real` |
| 분석 데이터 | JSON 파일만 쓴다. DB는 없다 |
| 실행 방법 | ① 로컬에서 uvicorn 직접 실행 ② Docker(`docker compose`) |
| 설정 | 환경변수만 쓴다. 코드에 비밀값은 없다 |
| 헬스체크 | `GET /health` → `{"status": "ok"}` |
| 인증 | 관리자 API만 로그인 필요(계정 1개, 환경변수). 사용자용 API는 없음(8절) |

두 실행 방법은 같은 코드를 쓴다. 따라서 응답도 같다. 2026-12-15에 경로 1,264개를 비교해 확인했다(mock·real 모두 바이트 단위로 같음).

---

## 2. 환경변수

`backend/config.py`가 읽는다. **아무것도 설정하지 않으면 로컬 개발용 기본값으로 동작한다.**

| 이름 | 기본값 | 설명 |
|---|---|---|
| `DATA_MODE` | `mock` | `mock`이나 `real`만 허용한다. 다른 값이면 서버가 켜지지 않는다 |
| `CORS_ORIGINS` | `http://localhost:5173` | API를 호출할 수 있는 FE 주소. 여러 개면 쉼표로 구분한다. 앞뒤 공백과 빈 항목은 무시한다 |
| `AI_DATA_DIR` | `ai_data/` (저장소 최상위) | AI 분석 파일 폴더. real 모드에서 쓴다 |
| `CATALOG_DIR` | `backend/catalog/` | 상점 정보와 Steam 공지 스냅샷 폴더. real 모드에서 쓴다 |
| `UPDATE_REQUESTS_FILE` | `backend/data/update_requests.json` | real 모드에서 업데이트 요청을 저장하는 파일 |
| `PORT` | `8000` | **Docker 이미지에서만** 쓴다. 로컬 uvicorn은 `--port` 옵션으로 정한다 |
| `HOST_PORT` | `8000` | **docker compose에서만** 쓴다. 내 PC 쪽 포트다 |

**경로 규칙**
- 값이 비어 있으면 기본값을 쓴다.
- 상대경로는 서버를 켠 위치가 아니라 **저장소 최상위**를 기준으로 해석한다. 그래서 `AI_DATA_DIR=ai_data`는 어느 폴더에서 켜도 같은 곳을 가리킨다.
- 경로가 틀려도 서버는 켜진다. 이때 real 모드에서는 게임이 0개가 된다. 시작 로그에 `WARNING: [real] 반영된 게임이 0개예요`가 찍히고, 게임 API는 모두 404를 돌려준다.

예시는 저장소 최상위의 `.env.example`에 있다.

---

## 3. 로컬 실행 (Docker 없이)

기존 방식 그대로다.

```bash
cd steam-review-analyzer
python -m venv .venv && source .venv/bin/activate   # 처음 한 번
pip install -r requirements.txt                       # 처음 한 번, requirements.txt가 바뀌었을 때

uvicorn backend.main:app --reload                     # mock 모드
DATA_MODE=real uvicorn backend.main:app --reload      # real 모드
```

- 주소는 `http://localhost:8000`, API 문서는 `http://localhost:8000/docs`다.
- 환경변수를 파일로 관리하려면 `.env.example`을 `.env`로 복사한다. 그다음 `uvicorn backend.main:app --env-file .env`로 실행한다. `.env`는 git에 올라가지 않는다.
- Windows에서는 `requirements.txt`의 `uvloop` 설치가 실패한다(BE_TODO BE-01, 미해결).

**테스트**
```bash
pytest                     # 2026-12-15 기준 1114개 통과 (약 17초)
python -m backend.check_data   # real 데이터 점검 (5절)
```

> `DATA_MODE=real pytest`로 실행하지 않는다.
> - `tests/test_mocks.py`는 mock 모드 전용이라 실패한다.
> - 업데이트 요청 테스트가 실제 `backend/data/update_requests.json`에 요청을 써 버린다.
>
> real 모드는 `tests/test_real_mode.py`가 따로 검사한다. 이 테스트는 임시 파일을 쓴다.

---

## 4. Docker 실행

관련 파일은 `Dockerfile`, `.dockerignore`, `docker-compose.yml`이다. Docker Desktop이 켜져 있어야 한다.

```bash
docker compose up --build                     # mock 모드
DATA_MODE=real docker compose up --build      # real 모드
HOST_PORT=8001 docker compose up --build      # 8000이 이미 쓰이고 있을 때

docker compose down                           # 끄기 (업데이트 요청 볼륨은 남는다)
docker compose down -v                        # 끄고 볼륨까지 삭제 (요청 기록도 지워진다)
```

`.env` 파일에 `DATA_MODE=real`을 적어 두면 매번 앞에 붙이지 않아도 된다.

### 4-1. 이미지에 들어가는 것과 빠지는 것

`.dockerignore`는 **"전부 제외한 뒤 필요한 것만 허용"** 방식이다.

| 들어감 | 빠짐 |
|---|---|
| `requirements.txt`, `backend/` 코드 | `ai_data/` (실행할 때 연결) |
| `backend/mocks/` (mock 모드용) | `backend/data/` (로컬 요청 파일 등) |
| `backend/catalog/` (기본값, compose에서는 호스트 폴더로 대체) | `tests/`, `scripts/`, `frontend/`, `docs/`, `.env`, `.git` |

- 베이스 이미지는 `python:3.15-slim`이다. 2026-12-15 빌드 기준으로 Python 3.15.3이 들어가고, 이미지 크기는 약 446MB다.
- 서버는 root가 아닌 `app` 사용자(uid 10001)로 실행된다.
- 실행 명령은 `uvicorn backend.main:app --host 0.0.0.0 --port ${PORT:-8000} --workers 1`이다.
- `HEALTHCHECK`는 30초마다 `/health`를 확인한다. 시작 후 60초 동안은 실패해도 봐준다.

### 4-2. compose의 데이터 연결

```
내 PC                         컨테이너
./ai_data          ──읽기 전용──▶ /data/ai_data     (AI_DATA_DIR)
./backend/catalog  ──읽기 전용──▶ /data/catalog     (CATALOG_DIR)
볼륨 state         ──읽기·쓰기──▶ /state            (UPDATE_REQUESTS_FILE=/state/update_requests.json)
```

- 컨테이너 안의 경로 세 개는 `docker-compose.yml`에 고정돼 있다. 데이터 위치를 바꾸려면 `volumes:`의 왼쪽 경로를 고친다.
- 데이터 폴더는 읽기 전용이라 컨테이너가 데이터 파일을 바꿀 수 없다.
- 업데이트 요청은 볼륨에 저장된다. 컨테이너를 다시 켜거나, 지우고 새로 만들어도 남는다. 로컬 실행에서 쓰는 `backend/data/update_requests.json`과는 **별개의 파일**이다.

### 4-3. 컨테이너에서 쓰는 명령

```bash
docker compose logs -f api                                      # 로그 보기
docker compose run --rm api python -m backend.check_data        # 데이터 점검 (real 데이터 기준)
docker compose restart api                                      # 데이터 교체 후 반영
```

---

## 5. AI 데이터 추가·교체와 캐시 갱신

### 5-1. 데이터가 어떻게 읽히나

real 모드의 서버는 **켜질 때 한 번** 데이터를 읽는다(`backend/main.py`의 `lifespan`).
- 읽는 대상은 `AI_DATA_DIR`과 `CATALOG_DIR`이다.
- 읽은 결과로 61개 게임의 응답을 모두 만들어 메모리에 둔다(`backend/real_data.py`의 `games()`, `lru_cache`).
- 2026-12-15 측정: 약 5.5초, 메모리 약 100MB.

**따라서 JSON 파일을 바꿔도 실행 중인 서버에는 반영되지 않는다. 서버를 다시 켜야 반영된다.**
- 캐시를 지우는 API는 없다. 인증 없이 그런 API를 열면 위험해서 일부러 만들지 않았다.
- `uvicorn --reload`는 `.py` 파일만 감시한다. JSON이 바뀐 것은 알아채지 못한다.

문제가 있는 게임은 **그 게임만 빠지고** 서버는 계속 동작한다. 빠진 게임은 404를 돌려주고, 이유는 `[real]`로 시작하는 로그에 남는다.

| 경우 | 결과 |
|---|---|
| 폴더 이름이 앱 번호(숫자)가 아님 | 건너뛴다 (WARNING) |
| `backend/catalog/games.json`에 상점 정보가 없음 | 건너뛴다 (WARNING) |
| 세 파일 중 하나라도 없음 | 건너뛴다 (WARNING) |
| JSON 문법 오류, 필수 필드 누락, `appid`가 폴더 이름과 다름 등 | 건너뛴다 (ERROR, 예외 종류와 메시지) |
| Steam 공지 스냅샷이 없음 | 게임은 반영한다. 기준 업데이트만 숨긴다 (WARNING) |

### 5-2. 데이터 점검 명령

```bash
python -m backend.check_data
AI_DATA_DIR=/다른/경로/ai_data python -m backend.check_data   # 다른 위치를 검사
```

- 서버와 **같은 함수**(`real_data.games()`)로 데이터를 읽어 본다. 파일은 읽기만 하고, 실행 중인 서버에는 영향이 없다.
- 결과는 다음과 같다.
  - 이상 없음: `결과: 이상 없음`, 종료 코드 0
  - 다음 중 하나라도 있으면 종료 코드 1: 앱 번호가 아닌 폴더, 반영되지 않은 게임, 공지 스냅샷이 없는 게임
- 판단 기준은 pytest의 `test_all_ai_data_games_are_loaded`와 같다.
- 이 명령은 데이터 형식을 **서버가 실제로 읽을 수 있는지**만 확인한다. 분석 내용이 맞는지는 확인하지 않는다.

### 5-3. 새 게임 추가

`backend/catalog/README.md`의 순서를 따른다.

1. AI 담당자가 `ai_data/{app_id}/`에 세 파일(`games.json`, `reviews_stats.json`, `reviews_situations.json`)을 올린다. 별도 브랜치에서 PR로 보낸다(`ai_data/README.md`).
2. BE가 그 파일을 받는다. AI 원본 파일은 고치지 않는다.
3. `python scripts/fetch_store_info.py`로 상점 정보를 `backend/catalog/games.json`에 추가한다. Steam 상점 API를 호출하므로 인터넷이 필요하다.
4. 3번이 마지막에 출력하는 `python scripts/fetch_steam_events.py {app_id …}`를 실행한다.
5. `python -m backend.check_data`로 점검한다.
6. `python scripts/make_mocks.py`로 mock을 다시 만든다. mock 모드와 테스트가 같은 게임을 쓰기 때문이다.
7. `pytest`를 실행한다.
8. 서버를 다시 켠다.

### 5-4. 기존 게임 재분석(교체)

1. AI 담당자가 **같은 폴더의 세 파일을 통째로 덮어쓴다.** 일부만 고치지 않는다.
2. 새 게임 추가의 5~8번을 한다. 상점 정보는 이미 있으므로 3·4번은 필요 없다.

### 5-5. Docker·서버 환경에서 반영하기

compose 기준이다. 데이터는 이미지 밖에 있으므로 **이미지를 다시 빌드하지 않는다.**

```bash
git pull                                                     # 또는 ai_data·catalog 파일을 서버에 복사
docker compose run --rm api python -m backend.check_data     # 종료 코드 0인지 확인
docker compose restart api                                   # 반영 (재시작에 약 6초)
```

이미지를 다시 빌드하는 경우는 `backend/` 코드나 `requirements.txt`가 바뀌었을 때뿐이다(`docker compose up --build`).

### 5-6. 데이터 기준일과 버전

- 게임별 수집 시각은 AI 파일 `games.json`의 `collected_at`에 있다. 관리자 API의 `last_collected_at`으로 나온다.
- 반영 시각은 `backend/catalog/games.json`의 `published_at`에 있다. 게임 API와 관리자 API의 `last_published_at`으로 나온다.
- 데이터셋 전체의 "버전"은 따로 없다. 지금은 **git 커밋**이 그 역할을 한다. `ai_data/`가 git으로 관리되기 때문이다. 서버에 반영한 커밋은 `git rev-parse HEAD`로 확인한다.

---

## 6. 클라우드 배포 시 설정

**구체적인 클라우드 서비스는 아직 정하지 않았다.** 이 절은 지금의 이미지를 어느 클라우드에 올리든 맞춰야 할 조건만 정리한다. 실제 클라우드 배포는 아직 해 보지 않았다.

### 6-1. 환경변수

| 이름 | 배포 시 값 | 비고 |
|---|---|---|
| `DATA_MODE` | `real` | 이미지 기본값은 `mock`이다 |
| `CORS_ORIGINS` | 배포된 FE 주소. 예: `https://setup.example.com` | 프로토콜(`https://`)까지 정확히 쓴다. 끝에 `/`를 붙이지 않는다 |
| `AI_DATA_DIR` | ai_data를 연결한 경로 | 이미지 기본값은 `/data/ai_data` |
| `CATALOG_DIR` | (선택) catalog를 연결한 경로 | 지정하지 않으면 이미지 안의 `backend/catalog`를 쓴다. 이 경우 새 게임을 추가할 때 이미지를 다시 빌드해야 한다 |
| `UPDATE_REQUESTS_FILE` | 유지되는 디스크 위의 경로 | 이미지 기본값은 `/state/update_requests.json` |
| `PORT` | 클라우드가 정해 주는 값 | 많은 서비스가 `PORT`를 자동으로 넣어 준다. 이미지는 그 값을 따른다 |

### 6-2. 데이터를 어디에 둘까

이미지에는 `ai_data`가 없다. 클라우드에서는 다음 중 하나가 필요하다.

- **디스크(볼륨)를 연결할 수 있는 서비스**: ai_data와 catalog를 디스크에 두고 연결한다. 이 경우 데이터만 바꾸고 재시작하면 반영된다.
- **디스크를 연결할 수 없는 서비스**: 데이터를 이미지에 함께 넣는 별도 Dockerfile이 필요하다. **지금은 없다.** 이 방식은 데이터가 바뀔 때마다 이미지를 다시 빌드해야 한다.

### 6-3. 반드시 지킬 것

- **워커는 1개만 쓴다.** 실데이터 캐시와 업데이트 요청 목록이 프로세스 메모리에 있다. 워커나 인스턴스가 여러 개면 서로 요청 목록이 어긋나고, 같은 파일을 동시에 쓰다가 충돌할 수 있다. 자동 확장(오토스케일)으로 인스턴스를 늘리지 않는다.
- **업데이트 요청 파일은 유지되는 디스크에 둔다.** 재배포할 때 파일 시스템을 초기화하는 서비스에서는 요청 기록이 사라진다.
- **메모리는 최소 512MB를 권장한다.** real 모드 데이터가 약 100MB이고, 여기에 Python과 FastAPI가 쓰는 메모리가 더해진다. 실제 클라우드에서는 측정하지 않았다.
- **시작 시간**: real 모드는 켜지는 데 몇 초가 걸린다(로컬 약 6초). 클라우드의 헬스체크 시작 대기 시간을 넉넉히 둔다.
- **HTTPS**: 앱은 HTTP로 응답한다. HTTPS는 클라우드의 로드밸런서나 프록시가 맡는다고 가정한다.

### 6-4. 로그와 오류

- 로그는 표준 출력으로 나간다(uvicorn 로그와 `[real]` 데이터 로그). 클라우드의 로그 화면에서 볼 수 있다.
- 오류 응답은 명세 1-9 형식(`{"error": {"code", "message"}}`)을 따른다. 404, 422, 그리고 직접 정의한 오류가 여기에 해당한다.
- 예상하지 못한 서버 오류(500)는 FastAPI 기본 응답이다. 이 형식으로 통일돼 있지 않다.

---

## 7. FE 담당자용: API 주소 설정

FE는 `frontend/src/api/client.ts`에서 `VITE_API_BASE_URL`을 읽는다. 값이 없으면 `http://localhost:8000`을 쓴다.

**로컬 개발**
- BE를 8000 포트에서 켰다면 설정할 것이 없다.
- 다른 주소를 쓸 때만 `frontend/.env.example`을 `frontend/.env.local`로 복사하고 값을 바꾼다. `.env.local`은 git에서 제외된다.
- 예: Docker를 `HOST_PORT=8001`로 띄웠다면 `VITE_API_BASE_URL=http://localhost:8001`

**배포용 빌드**
- Vite는 이 값을 **빌드할 때** 결과물에 넣는다. 배포한 뒤에 바꿀 수 없고, 바꾸려면 다시 빌드해야 한다.
  ```bash
  cd frontend
  VITE_API_BASE_URL=https://api.setup.example.com npm run build   # 또는 frontend/.env.production에 적기
  ```
- 끝에 `/`를 붙이지 않는다. 값을 빈 문자열로 두면 기본값이 적용되지 않는다.
- **BE의 `CORS_ORIGINS`에 FE의 배포 주소를 꼭 넣어야 한다.** 둘 중 하나라도 빠지면 브라우저가 호출을 막는다. 콘솔에 CORS 오류가 보이면 이 설정부터 확인한다.
- FE는 `BrowserRouter`를 쓴다. 정적 호스팅에서 `/games/…` 주소로 바로 들어오거나 새로고침하면 404가 날 수 있다. 이를 막으려면 모든 경로를 `index.html`로 돌려주는 설정이 필요하다. FE 호스팅 쪽 설정이고, 아직 정해지지 않았다.

---

## 8. 보안: 관리자 로그인

**(갱신 2026-12-15)** 관리자 로그인과 요청 상태 변경을 추가했다. API 모양은 `docs/admin-api-spec.md`에 있다.

| API | 로그인 |
|---|---|
| `POST /api/admin/login` | 없음 (여기서 토큰을 받는다) |
| `PATCH /api/admin/update-requests/{request_id}` | 항상 필요 |
| `GET /api/admin/game-updates`, `GET /api/admin/update-requests` | `ADMIN_READ_REQUIRES_AUTH`가 `true`(기본)일 때 필요 |

환경변수:

| 이름 | 설명 |
|---|---|
| `ADMIN_LOGIN_ID`, `ADMIN_PASSWORD` | 관리자 계정 1개 |
| `ADMIN_TOKEN_SECRET` | 토큰 서명용 비밀값. 바꾸면 이미 발급한 토큰이 모두 무효가 된다 |
| `ADMIN_READ_REQUIRES_AUTH` | `true`(기본) 또는 `false`. 다른 값이면 서버가 켜지지 않는다 |

- 세 값(`ADMIN_LOGIN_ID`, `ADMIN_PASSWORD`, `ADMIN_TOKEN_SECRET`) 중 하나라도 비면 로그인이 항상 실패한다. 시작 로그에 `WARNING: [admin] ... 관리자 로그인이 항상 실패해요`가 찍힌다.
- `ADMIN_READ_REQUIRES_AUTH=false`는 발표용 임시 설정이다. 관리자 조회 API가 누구나 볼 수 있게 열린다. 시작 로그에 경고가 찍힌다. **공개 배포 전에는 `true`로 둔다.**
- 값은 `.env`에 적는다(git 제외). 코드나 `.env.example`에 실제 값을 넣지 않는다.
- 토큰은 8시간 뒤 만료된다. 서버가 토큰을 저장하지 않으므로 서버를 다시 켜도 만료 전 토큰은 그대로 쓸 수 있다.

아직 남은 점:
- `POST /api/games/{app_id}/update-requests`는 사용자용이라 로그인 없이 열려 있다. 같은 게임에 미처리 요청이 있으면 새로 만들지 않아서 요청 파일은 게임 수만큼만 늘어난다. 요청 횟수 제한(429)은 없다.
- 로그인 시도 횟수 제한이 없다. 비밀번호를 길게 정한다.
- `/docs`와 `/openapi.json`(API 문서)도 공개된다.

---

## 9. 아직 하지 않은 일

| 항목 | 상태 |
|---|---|
| 실제 클라우드 배포 | 안 함. 서비스도 정하지 않았다 |
| 관리자 인증 | 계정 1개, 환경변수로 설정(8절). 여러 계정·DB 저장은 안 함 |
| 업데이트 요청의 DB 저장 | 안 함. 파일로 저장한다(`docs/db-design.md`) |
| 사용자 요청 상태 조회 API | 없음. 관리자 상태 변경 API는 있다(8절) |
| 요청 횟수 제한(429) | 없음 |
| 서버 재시작 없는 데이터 갱신 | 없음. 재시작으로 반영한다 |
| Steam 리뷰 자동 수집과 AI 재분석 | 범위 밖 |
| 데이터를 넣은 이미지(디스크 연결이 안 되는 클라우드용) | 없음 |
| 실행용 의존성 분리(이미지 크기 줄이기) | 안 함. `requirements.txt`를 그대로 설치한다 |
| Windows의 uvloop 설치 문제 | 미해결(BE-01) |
| 500 오류의 응답 형식 통일 | 안 함 |
