# SETUP 프론트엔드

SETUP은 Steam 한국어 리뷰를 요소별로 분석해, 내가 중요하게 보는 요소를 고르면 게임을 추천하고 그 근거를 실제 리뷰에서 확인할 수 있게 돕는 서비스입니다. 이 폴더는 그 웹 화면입니다.

지금은 백엔드의 Mock 서버와 연동해 로컬에서 실행합니다. 배포는 아직 하지 않았습니다.

## 구현 범위

| 화면 | 주소 |
|---|---|
| 첫 방문 소개 화면, 선호도 선택, 추천 목록, 검색 | `/` |
| 게임 요약 (내 기준으로 본 평가, 장점·주의, 업데이트 요청) | `/games/:appId` |
| 요소별 평가 (요약, 비율, 근거 구절, 리뷰 원문) | `/games/:appId/aspects` |
| 상황별 리뷰 | `/games/:appId/situations` |
| 상세 분석 (플레이타임 구간별 언급 비율과 평가 변화) | `/games/:appId/detail` |
| 장단점 상세 | `/games/:appId/proscons` |
| 관리자 화면 (게임 업데이트 현황, 사용자 요청 목록) | `/admin` |

- 연동한 API는 `docs/api-spec.md`(v0.3.1)의 8개입니다: 추천, 게임 정보, 분석, 리뷰, 상황별 리뷰, 업데이트 요청, 관리자 조회 2개.
- 관리자 화면은 조회만 합니다. 로그인과 요청 상태 변경은 API가 아직 없어 만들지 않았습니다.

## 기술 스택

Vite 8, React 19, TypeScript 7, react-router-dom 7, vitest(단위 테스트), oxlint(린트)

## 필요한 환경

| 항목 | 내용 |
|---|---|
| Node.js | 22.12 이상 (의존 패키지 vite·vitest의 요구 조건). 22.19.0에서만 확인했습니다 |
| npm | 11.6.0에서 확인했습니다 |
| Python | Mock 서버용. 3.13.7에서 확인했습니다 |
| 운영체제 | Windows 10에서만 확인했습니다. macOS·Linux에서는 확인하지 못했습니다 |

아래 명령은 모두 Windows PowerShell 기준입니다. 터미널 두 개(백엔드용, 프론트용)가 필요합니다.

폴더 구조는 백엔드 저장소 안에 `frontend/` 폴더가 있다고 가정하고 적었습니다. 저장소 구조가 다르게 정해지면 경로만 바꿔 주세요. 아래에서 `<백엔드 폴더>`는 `requirements.txt`와 `backend/`가 있는 폴더입니다.

## 1. Mock 서버 실행 (터미널 1)

백엔드 안내(`docs/mock-guide.md`)의 `pip install -r requirements.txt`는 Windows에서 실패합니다. `requirements.txt`의 `uvloop`이 Windows를 지원하지 않기 때문입니다. 아래 두 방법 중 하나를 쓰면 백엔드 파일을 고치지 않고 실행할 수 있습니다.

### 방법 A. 필요한 패키지만 설치 (프론트 실행에는 이것으로 충분합니다)

```powershell
cd <백엔드 폴더>
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install fastapi==0.165.1 uvicorn==0.55.0 pydantic==2.14.4 pydantic-settings==2.16.4
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --port 8000
```

이 네 패키지만으로 프론트가 쓰는 API가 모두 응답하는 것을 확인했습니다(2026-12-13). 백엔드 테스트 도구(pytest)는 들어 있지 않습니다.

### 방법 B. `uvloop` 줄만 뺀 사본으로 전체 설치

```powershell
cd <백엔드 폴더>
python -m venv .venv
Get-Content requirements.txt | Where-Object { $_ -notmatch '^uvloop' } | Set-Content "$env:TEMP\requirements-no-uvloop.txt"
.\.venv\Scripts\python.exe -m pip install -r "$env:TEMP\requirements-no-uvloop.txt"
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --port 8000
```

사본은 임시 폴더에 만들어지고 `requirements.txt`는 바뀌지 않습니다. `uvloop`만 뺀 전체 설치 환경에서도 Mock 서버가 켜지는 것을 확인했습니다. 지금 백엔드의 자동 테스트는 프론트 쪽에서 돌려 보지 않았습니다.

### 확인

- 브라우저에서 `http://localhost:8000/health`를 열어 `{"status":"ok"}`가 나오면 정상입니다.
- API 문서는 `http://localhost:8000/docs`입니다.
- Mock 서버를 다시 켜면 업데이트 요청 목록이 처음 상태로 돌아갑니다.
- 프론트는 기본 실행(mock 모드)으로만 확인했습니다. 실데이터 모드(`DATA_MODE=real`)로는 실행해 보지 않았습니다.

## 2. 프론트 실행 (터미널 2)

```powershell
cd frontend
npm ci
npm run dev
```

브라우저에서 `http://localhost:5173`을 엽니다. 처음에는 소개 화면이 보입니다. '내 기준으로 게임 찾기'를 누르고 중요한 요소 2개와 걱정되는 요소 2개를 고르면 추천 목록이 나옵니다.

- 개발 서버 포트는 5173으로 고정돼 있습니다(`vite.config.ts`). 5173을 다른 프로그램이 쓰고 있으면 실행되지 않습니다.
- 선호도는 브라우저에 저장됩니다. 저장된 선호도가 있으면 소개 화면 없이 추천 목록이 바로 보입니다. 소개 화면을 다시 보려면 시크릿 창으로 열거나 브라우저의 사이트 데이터를 지웁니다. 선호도는 오른쪽 위 '선호도 변경'으로 바꿉니다.

## 환경 변수

| 이름 | 내용 |
|---|---|
| `VITE_API_BASE_URL` | API 주소. 값이 없으면 `http://localhost:8000`을 씁니다 |
| `VITE_NEUTRAL_PHRASES` | `on`이면 요소별 평가에 보통 평가의 근거 구절 칸이 더 보입니다. 팀 협의 전이라 기본은 꺼져 있습니다 |

- Mock 서버를 8000에서 켰다면 아무것도 설정하지 않아도 됩니다.
- 다른 주소를 쓰려면 프론트를 켜는 터미널에서 먼저 값을 지정합니다.

```powershell
$env:VITE_API_BASE_URL = "http://localhost:8013"
npm run dev
```

- 이 값은 그 터미널 창에서만 유지됩니다. 값을 바꾼 뒤에는 개발 서버를 다시 켜야 합니다.
- 계속 같은 주소를 쓰려면 `.env.example`을 `.env.local`로 복사해 값을 바꿉니다. `.env.local`은 저장소에 올라가지 않습니다. (Vite의 표준 방식입니다. 이 프로젝트에서는 위의 터미널 지정 방식만 실행해 확인했습니다.)

## CORS와 포트 충돌

- Mock 서버는 기본으로 `http://localhost:5173`에서 온 요청만 허용합니다. 프론트를 다른 포트에서 켜면 화면에 서버에 연결할 수 없다는 오류가 납니다.
- 허용할 주소는 Mock 서버를 켤 때 환경 변수 `CORS_ORIGINS`로 지정합니다. 여러 개면 쉼표로 구분합니다.
- 5173이나 8000을 이미 쓰고 있을 때는 두 서버를 모두 다른 포트로 켭니다.

```powershell
# 터미널 1 (백엔드 폴더)
$env:CORS_ORIGINS = "http://localhost:5187"
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --port 8013

# 터미널 2 (frontend 폴더)
$env:VITE_API_BASE_URL = "http://localhost:8013"
npx vite --port 5187 --strictPort
```

이 조합(8013, 5187)으로 실행되는 것을 확인했습니다.

## 확인용 화면 주소

| 주소 | 볼 수 있는 것 |
|---|---|
| `/` | 소개 화면(선호도가 없을 때), 선호도 선택, 추천 목록, 검색 |
| `/games/1627720` | 게임 요약. 요소 카드를 누르면 요소별 평가로 갑니다 |
| `/games/1627720/aspects?aspect=story` | 요소별 평가. 근거 구절을 누르면 그 리뷰의 원문에서 구절이 강조됩니다 |
| `/games/1627720/situations` | 상황별 리뷰 |
| `/games/1627720/detail?aspect=story` | 상세 분석. 그래프의 구간을 누르면 그 구간의 리뷰가 열립니다 |
| `/games/1627720/proscons` | 장단점 상세 |
| `/games/9999001` | 전체 집계만 있는 게임(`overall_only`) |
| `/games/9999002` | 분석 데이터가 없는 게임(`not_analyzed`) |
| `/games/123` | 없는 게임 |
| `/admin` | 관리자 화면 |

## Mock 데이터의 종류

| 게임 | 설명 |
|---|---|
| 1627720 P의 거짓, 1091500 사이버펑크 2077, 730 카운터 스트라이크 2 | AI 분석 결과를 담은 데이터입니다. 게임마다 리뷰 600건이 표본입니다 |
| 578080 배틀그라운드 | 실제 리뷰 문장에 라벨을 붙인 더미 데이터입니다(480건). 라벨은 검수된 정답이 아닙니다 |
| 9999001~9999005 (`[테스트]`) | 화면 상태를 확인하려고 만든 가상 게임입니다. 수치와 리뷰가 실제가 아닙니다 |

- 추천 목록에는 `[테스트]` 게임이 함께 나옵니다.
- 게임별 구성은 백엔드의 `docs/mock-guide.md`에 있습니다.

## 검사 명령

`frontend` 폴더에서 실행합니다.

| 명령 | 내용 | 정상 결과 |
|---|---|---|
| `npx tsc -b` | 타입 검사 | 출력 없이 끝남 |
| `npm run lint` | 린트 | 경고·오류 없음 |
| `npm test` | 단위 테스트 | 642개 통과 |
| `npm run build` | 타입 검사 + 빌드 | `dist/` 생성 |

## 표시 기준

팀이 정한 기준(`docs/api-spec.md` 1-5절)

- 비율과 판정은 평가 10건부터 보여 줍니다.
- 요약 문장은 평가 3건부터, 해시태그는 10건부터 보여 줍니다(서버가 값을 줄 때).
- 게임 요약의 장점·주의는 평가 30건 이상인 요소에서 서버가 고릅니다.
- 추천 점수와 순위는 서버가 계산합니다. 계산식은 팀 협의 전 임시 기준입니다.

프론트가 임시로 정한 기준(팀 확정 아님)

- '긍정 우세', '압도적' 같은 판정의 경계, 게임 요약의 '기대해도 좋아요' 같은 문장의 경계
- 상세 분석 그래프 위 한 문장을 고르는 규칙
- 근거 구절로 보여 주는 최소 글자 수

이 값들은 `src/constants/thresholds.ts`에 모여 있습니다.

## 검증 범위와 알려진 제한

- 확인한 것: Mock 서버 연동. 화면의 숫자와 문장을 API 응답과 대조했습니다. 화면 너비 1280·768·420·390·375px에서 확인했습니다.
- 확인하지 못한 것: 실데이터 모드와 실제 DB 연동, AI 라벨의 정확도, Chrome 외 브라우저, 실제 휴대 기기, 화면 낭독 프로그램.
- 업데이트 요청은 접수 결과만 보여 줍니다. 요청해도 분석이 자동으로 실행되지는 않습니다.
- 관리자 화면에는 로그인이 없습니다. 관리자 API에 아직 인증이 없기 때문입니다.
- 검색은 추천 목록 안에서 이름으로 찾습니다.
- 소개 화면의 게임 표지 세 장은 주소를 코드에 적어 둔 것입니다(`src/constants/introCovers.ts`). 처음 온 사용자에게는 선호도가 없어 추천 API를 부를 수 없기 때문입니다.

## 배포할 때 참고 (아직 하지 않았습니다)

FE와 BE를 따로 배포하게 되면 다음 설정이 필요합니다. 로컬에서만 확인했고 배포 환경에서는 확인하지 못했습니다.

- API 주소: `VITE_API_BASE_URL`은 빌드할 때 코드에 들어갑니다. 배포용으로 빌드하기 전에 실제 API 주소를 지정해야 합니다.
- CORS: 백엔드의 `CORS_ORIGINS`에 프론트 배포 주소를 넣어야 합니다.
- 주소 직접 접속: 화면 주소를 브라우저 주소로 직접 다루는 방식(BrowserRouter)이라, `/games/1627720` 같은 주소로 바로 들어오거나 새로고침해도 `index.html`을 돌려주도록 호스팅을 설정해야 합니다.

## 관련 문서

| 문서 | 내용 |
|---|---|
| `docs/api-spec.md` | API 계약 |
| `docs/mock-guide.md` | Mock 서버와 데이터 안내 |
