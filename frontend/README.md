# SETUP 프론트엔드

SETUP은 Steam 한국어 리뷰를 속성별로 분석해, 내 취향에 맞는 게임을 찾고 구매 전에 장점·주의사항·불만을 근거 리뷰와 함께 확인할 수 있게 돕는 서비스입니다. 이 폴더는 그 사용자용 화면(1차 구현본)입니다.

지금은 백엔드의 Mock 서버와 연동해 로컬에서 실행합니다. 실제 DB 연동과 배포는 아직 하지 않았습니다.

## 구현 범위

| 화면 | 주소 |
|---|---|
| 선호도 조사, 추천·검색 | `/` |
| 게임 홈 (근거 리뷰, 입문 한줄평, 업데이트 요청) | `/games/:appId` |
| 입문 가이드 | `/games/:appId/beginner-guide` |
| 주요 불만 | `/games/:appId/complaints` |
| 상세 분석: 속성별 평가 | `/games/:appId/analysis` |
| 상세 분석: 플레이타임별 비교 | `/games/:appId/analysis/playtime` |

- 연동한 API는 `api-spec.md` 2장의 P0 사용자용 7개입니다.
- 관리자 화면은 구현하지 않았습니다.

## 기술 스택

Vite 8, React 19, TypeScript 7, react-router-dom 7, vitest(단위 테스트), oxlint(린트)

## 필요한 환경

| 항목 | 내용 |
|---|---|
| Node.js | 22.12 이상 (의존 패키지 vite·vitest의 요구 조건). 22.19.0에서만 확인했습니다 |
| npm | 11.6.0에서 확인했습니다 |
| Python | Mock 서버용. 3.13.7에서 확인했습니다. 백엔드 문서에는 버전이 적혀 있지 않습니다 |
| 운영체제 | Windows 10에서만 확인했습니다. macOS·Linux에서는 확인하지 못했습니다 |

아래 명령은 모두 Windows PowerShell 기준입니다. 터미널 두 개(백엔드용, 프론트용)가 필요합니다.

폴더 구조는 백엔드 저장소 안에 `frontend/` 폴더가 있다고 가정하고 적었습니다. 저장소 구조가 다르게 정해지면 경로만 바꿔 주세요. 아래에서 `<백엔드 폴더>`는 `requirements.txt`와 `backend/`가 있는 폴더입니다.

## 1. Mock 서버 실행 (터미널 1)

백엔드 안내(`docs/mock-guide.md`)의 `pip install -r requirements.txt`는 Windows에서 실패합니다. `requirements.txt`의 `uvloop`이 Windows를 지원하지 않기 때문입니다. 아래 두 방법 중 하나를 쓰면 백엔드 파일을 고치지 않고 실행할 수 있습니다. 둘 다 Windows에서 확인한 방법입니다.

### 방법 A. 필요한 패키지만 설치 (프론트 실행에는 이것으로 충분합니다)

```powershell
cd <백엔드 폴더>
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install fastapi==0.165.1 uvicorn==0.55.0 pydantic==2.14.4 pydantic-settings==2.16.4
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --port 8000
```

Mock의 모든 API가 응답합니다. 필요한 패키지만 설치하는 방법은 Mock 서버 실행과 프론트엔드 연동을 위한 환경입니다. 백엔드 테스트 도구(pytest)는 포함되어 있지 않으므로, 백엔드 자동 테스트를 실행하려면 방법 B의 전체 설치 환경을 이용해 주세요.

### 방법 B. `uvloop` 줄만 뺀 사본으로 전체 설치 (백엔드 테스트도 실행할 때)

```powershell
cd <백엔드 폴더>
python -m venv .venv
Get-Content requirements.txt | Where-Object { $_ -notmatch '^uvloop' } | Set-Content "$env:TEMP\requirements-no-uvloop.txt"
.\.venv\Scripts\python.exe -m pip install -r "$env:TEMP\requirements-no-uvloop.txt"
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --port 8000
```

사본은 임시 폴더에 만들어지고 `requirements.txt`는 바뀌지 않습니다. 이 방법으로 설치하면 `.\.venv\Scripts\python.exe -m pytest -q`가 통과합니다(203개).

### 확인

- 브라우저에서 `http://localhost:8000/health`를 열어 `{"status":"ok"}`가 나오면 정상입니다.
- API 문서는 `http://localhost:8000/docs`입니다.
- `.venv` 폴더는 백엔드 `.gitignore`에 들어 있어 저장소에 올라가지 않습니다.
- Mock 서버를 다시 켜면 업데이트 요청 목록이 처음 상태로 돌아갑니다.

## 2. 프론트 실행 (터미널 2)

```powershell
cd frontend
npm ci
npm run dev
```

브라우저에서 `http://localhost:5173`을 엽니다. 처음에는 선호도 조사가 뜨고, 속성을 4개 고르면 추천 목록이 나옵니다.

- 개발 서버 포트는 5173으로 고정돼 있습니다(`vite.config.ts`). 5173을 다른 프로그램이 쓰고 있으면 실행되지 않습니다.
- 선호도는 브라우저에 저장됩니다. 처음 상태로 되돌리려면 화면의 '선호도 수정'을 쓰거나 브라우저의 사이트 데이터를 지웁니다.

## API 주소 설정 (`VITE_API_BASE_URL`)

- 프론트는 환경 변수 `VITE_API_BASE_URL`의 주소로 API를 호출합니다. 값이 없으면 `http://localhost:8000`을 씁니다.
- Mock 서버를 8000에서 켰다면 아무것도 설정하지 않아도 됩니다.
- 다른 주소를 쓰려면 프론트를 켜는 터미널에서 먼저 값을 지정합니다.

```powershell
$env:VITE_API_BASE_URL = "http://localhost:8011"
npm run dev
```

- 이 값은 그 터미널 창에서만 유지됩니다. 값을 바꾼 뒤에는 개발 서버를 다시 켜야 합니다.
- 계속 같은 주소를 쓰려면 `.env.example`을 `.env.local`로 복사해 값을 바꿉니다. `.env.local`은 저장소에 올라가지 않습니다. (Vite의 표준 방식입니다. 이 프로젝트에서는 위의 터미널 지정 방식만 실행해 확인했습니다.)

## CORS와 포트 충돌

- Mock 서버는 기본으로 `http://localhost:5173`에서 온 요청만 허용합니다. 프론트를 다른 포트에서 켜면 화면에 '서버에 연결할 수 없어요. 연결 상태를 확인해 주세요.'라는 오류가 납니다.
- 허용할 주소는 Mock 서버를 켤 때 환경 변수 `CORS_ORIGINS`로 지정합니다. 여러 개면 쉼표로 구분합니다.
- 5173이나 8000을 이미 쓰고 있을 때는 두 서버를 모두 다른 포트로 켭니다.

```powershell
# 터미널 1 (백엔드 폴더)
$env:CORS_ORIGINS = "http://localhost:5183"
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --port 8011

# 터미널 2 (frontend 폴더)
$env:VITE_API_BASE_URL = "http://localhost:8011"
npx vite --port 5183 --strictPort
```

이 조합(8011, 5183)으로 실행되는 것을 확인했습니다.

## 확인용 화면 주소

| 주소 | 볼 수 있는 것 |
|---|---|
| `/` | 선호도 조사, 추천 목록, 검색 |
| `/games/9999003` | 게임 홈. 장점·주의사항을 누르면 근거 리뷰가 열립니다 |
| `/games/9999003/beginner-guide` | 입문 가이드 |
| `/games/9999003/complaints` | 주요 불만 |
| `/games/9999003/analysis` | 상세 분석: 속성별 평가 |
| `/games/9999003/analysis/playtime` | 상세 분석: 플레이타임별 비교(평가 패턴 5종) |
| `/games/578080`, `/games/1627720` | 실제 리뷰 기반 게임(배틀그라운드, P의 거짓) |
| `/games/9999001` | 전체 집계만 있는 게임(`overall_only`) |
| `/games/9999002` | 분석 데이터가 없는 게임(`not_analyzed`) |
| `/games/123` | 없는 게임 |

## Mock 데이터의 종류

| 게임 | 종류 | 설명 |
|---|---|---|
| 578080 배틀그라운드, 1627720 P의 거짓 | 실제 리뷰 기반 Mock | 수집한 Steam 리뷰 888건에 감성분석 기준 v0.8로 라벨을 붙인 더미 데이터입니다. 라벨은 검수된 정답셋이 아닙니다 |
| 9999001~9999005 (`[테스트]`) | 기능 검증용 가상 데이터 | 상태별 화면, 평가 패턴, 추천 순위를 확인하려고 만든 가상 게임입니다. 수치와 리뷰가 실제가 아닙니다 |

- 실제 리뷰 기반 게임은 표본이 작아 입문 가이드와 플레이타임별 비교에서 '10건 미만', '판정 보류'가 많이 나옵니다. 기능을 확인할 때는 9999003이 편합니다.
- 게임별 구성은 백엔드의 `docs/mock-guide.md` 3장에 있습니다.

## 검사 명령

`frontend` 폴더에서 실행합니다.

| 명령 | 내용 | 정상 결과 |
|---|---|---|
| `npx tsc -b` | 타입 검사 | 출력 없이 끝남 |
| `npm run lint` | 린트 | 경고·오류 없음 |
| `npm test` | 단위 테스트 | 185개 통과 |
| `npm run build` | 타입 검사 + 빌드 | `dist/` 생성 |

## 검증 범위와 알려진 제한

- 확인한 것: Mock 서버 연동. 가상 게임 5개와 실제 리뷰 기반 Mock 2개로 화면과 API 응답을 대조했습니다.
- 확인하지 못한 것: 실제 DB 연동(백엔드에 아직 없습니다), AI 라벨의 정확도, Chromium 외 브라우저와 실제 휴대 기기.
- 관리자 화면이 없습니다. 업데이트 요청은 접수 결과만 보여 주고, 요청해도 분석이 자동으로 실행되지는 않습니다.
- 검색은 추천 목록 안에서 이름으로 찾습니다. 분석 데이터가 없는 게임은 추천에서 빠지므로 검색되지 않습니다.
- 추천 화면에서 게임 홈에 갔다가 뒤로 오면 '더 보기'와 검색어가 처음 상태로 돌아갑니다.
- 체감 난이도, 세부 불만 요인, '초반 플레이 재미' 카드는 데이터가 제공되지 않아 현재 범위에서 뺐습니다.

## 임시 정책

팀 협의 전인 임시 기준이 들어 있습니다. 확정된 정책이 아닙니다.

- 백엔드 Mock이 계산하는 것: 추천 점수식, 평가 0건 처리, 플레이타임 구간 산정, 장점·주의사항 선정, 불만 순위
- 프론트가 계산하는 것: 소표본(10건 미만) 표시, 평가 패턴 기준, 입문 한줄평 경계값
- 추천 목록을 '평가 근거 충족 / 부족 / 미산정'으로 나누는 묶음(속성별 10건 + 합계 80건)은 팀 확정 정책이 아니라 FE 개인 제안입니다.

자세한 내용과 논의할 점은 팀 메신저로 따로 전달하는 문서(SETUP 프론트엔드 1차 구현 공유 및 팀 확인 사항)에 있습니다. 프론트가 계산하는 기준값은 `src/constants/`에 모여 있습니다.

## 배포할 때 참고 (아직 하지 않았습니다)

FE와 BE를 따로 배포하게 되면 다음 설정이 필요합니다. 로컬에서만 확인했고 배포 환경에서는 확인하지 못했습니다.

- API 주소: `VITE_API_BASE_URL`은 빌드할 때 코드에 들어갑니다. 배포용으로 빌드하기 전에 실제 API 주소를 지정해야 합니다.
- CORS: 백엔드의 `CORS_ORIGINS`에 프론트 배포 주소를 넣어야 합니다.
- 주소 직접 접속: 화면 주소를 브라우저 주소로 직접 다루는 방식(BrowserRouter)이라, `/games/578080` 같은 주소로 바로 들어오거나 새로고침해도 `index.html`을 돌려주도록 호스팅을 설정해야 합니다.
- 관리자 API에는 아직 인증이 없습니다(`api-spec.md` 협의 항목).

## 관련 문서

| 문서 | 내용 |
|---|---|
| `docs/api-spec.md` | API 계약 |
| `docs/mock-guide.md` | Mock 서버와 데이터 안내 |
| 팀 확인 사항 문서 | 프론트 구현 공유, 확인 요청, 팀 협의 사항. 저장소에 올리지 않고 팀 메신저로 따로 전달합니다 |
