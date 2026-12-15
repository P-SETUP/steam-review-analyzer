# 관리자 로그인·요청 상태 변경 API

백엔드 → 프론트엔드 | 2026-12-15 | 경로와 상태값은 기존 명세(v21 3-6)와 같다. 5절 확인 사항은 FE 회신(2026-12-15)으로 확정했다. 구현: BE PR #31, FE PR #32.

## 한눈에 보기

| 구분 | 메서드 | 경로 | 인증 |
|---|---|---|---|
| 신규 | POST | `/api/admin/login` | 없음 |
| 신규 | PATCH | `/api/admin/update-requests/{request_id}` | **항상 필요** |
| 변경 | GET | `/api/admin/game-updates` | **필요** (A안 확정, 5절). 응답 모양은 그대로 |
| 변경 | GET | `/api/admin/update-requests` | 위와 같음 |

사용자용 API(게임 조회, 업데이트 요청 POST)는 바뀌지 않는다. 로그인 없이 지금처럼 쓰면 된다.

## 1. 인증 규칙

- 로그인하면 토큰을 받는다. 이후 관리자 API를 부를 때마다 헤더에 넣는다.
  ```
  Authorization: Bearer <access_token>
  ```
- 토큰은 `sessionStorage`에 보관한다. 8시간 뒤 만료된다.
- 로그아웃 API는 없다. 저장한 토큰을 지우면 로그아웃이다.
- 토큰이 없거나 만료되면 `401`이 온다. 토큰을 지우고 로그인 화면으로 보낸다.
  ```json
  { "error": { "code": "UNAUTHORIZED", "message": "관리자 로그인이 필요해요" } }
  ```

## 2. POST /api/admin/login

```json
// 요청
{ "login_id": "admin", "password": "••••••" }

// 응답 200
{ "access_token": "eyJ...", "token_type": "bearer", "expires_at": "2026-12-16T02:30:00+09:00" }
```

| 상황 | 상태 | code | message |
|---|---|---|---|
| 아이디 또는 비밀번호가 틀림 | 401 | `UNAUTHORIZED` | `아이디 또는 비밀번호가 올바르지 않아요` |
| 필드 누락 | 422 | `INVALID_PARAMETER` | `요청 값이 올바르지 않아요: password` |

- 틀린 쪽이 아이디인지 비밀번호인지는 알려 주지 않는다. `message`를 그대로 보여 주면 된다.
- 발표용 아이디·비밀번호는 따로 전달한다.

## 3. PATCH /api/admin/update-requests/{request_id}

```json
// 요청 (헤더에 토큰 필요)
{ "status": "progress" }   // pending(접수) / progress(처리 중) / done(완료)

// 응답 200: GET /api/admin/update-requests의 items 한 칸과 같은 모양
{
  "request_id": "2b6f1c3e-8a4d-4f0e-9c71-5d2e8f3a1b04",
  "app_id": 1245620,
  "name_ko": "엘든 링",
  "requested_at": "2026-12-14T21:03:11+09:00",
  "requester_type": "anonymous",
  "status": "progress"
}
```

| 상황 | 상태 | code |
|---|---|---|
| 로그인 안 함·토큰 만료 | 401 | `UNAUTHORIZED` |
| 없는 요청 ID | 404 | `REQUEST_NOT_FOUND` |
| status가 세 값이 아님·누락 | 422 | `INVALID_PARAMETER` |
| 미처리(pending·progress)로 바꾸는데 같은 게임에 다른 미처리 요청이 있음 | 409 | `CONFLICT` (신규 코드) |

- 세 상태 사이를 어느 방향으로든 바꿀 수 있다(잘못 눌렀을 때 되돌리기용). 같은 값을 보내도 `200`이다.
- 409는 "한 게임에 미처리 요청은 하나" 규칙을 지키려는 것이다. 이 규칙 때문에 실제로는 **완료(done)를 접수·처리 중으로 되돌릴 때**, 그 사이 같은 게임에 새 요청이 들어와 있으면 생긴다.
- 응답으로 목록의 그 줄만 바꾸면 된다. 상단 KPI(미처리 요청 수)는 `GET /api/admin/game-updates`를 다시 부르면 갱신된다.
- 상태를 "완료"로 바꿔도 수집·분석은 실행되지 않는다. 수집·반영 시각도 그대로다(기존 합의).

## 4. 이번에 넣지 않은 것

사용자용 요청 상태 조회 API, 기준 업데이트 날짜 수정·끄기, 로그아웃·내 정보 API는 발표 후로 미룬다. 사용자 화면은 지금처럼 "요청이 접수됐어요"까지만 보여 준다.

## 5. 확정 사항 (FE 회신 2026-12-15)

| 항목 | 결정 |
|---|---|
| 토큰 방식 | `Authorization: Bearer` 헤더, `sessionStorage` 보관, 8시간 만료 |
| 상태 되돌리기 | 세 상태 사이 어느 방향으로든 허용 (409 예외는 3절) |
| 관리자 조회 API 로그인 | **A안: 세 API 모두 로그인 필요.** 서버 기본값(`ADMIN_READ_REQUIRES_AUTH=true`) 그대로 쓴다 |

`ADMIN_READ_REQUIRES_AUTH=false`(B안)는 서버에 남아 있지만 쓰지 않는다. 발표 서버의 `.env`에도 넣지 않는다.
