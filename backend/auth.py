"""관리자 로그인과 토큰 검사 (docs/admin-api-spec.md).

토큰 = "본문.서명". 본문은 {"sub": 아이디, "exp": 만료 Unix 초}를 base64로 감싼 것이고,
서명은 ADMIN_TOKEN_SECRET으로 만든 HMAC-SHA256이다. 서버가 토큰을 저장하지 않아도
서명이 맞고 만료 전이면 우리가 발급한 토큰이다. (JWT와 같은 원리를 표준 라이브러리로만 구현)

설정값은 config 모듈에서 매번 읽는다(테스트가 monkeypatch로 바꿀 수 있게).
"""

import base64
import hashlib
import hmac
import json
from datetime import datetime, timedelta
from typing import Annotated

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from backend import config
from backend.constants import KST
from backend.errors import AppError

TOKEN_TTL = timedelta(hours=8)

# Swagger(/docs)에 Authorize 버튼이 생긴다. 헤더가 없을 때 직접 401을 내려고 auto_error=False
_bearer = HTTPBearer(auto_error=False, description="POST /api/admin/login으로 받은 access_token")


def is_configured() -> bool:
    return bool(config.ADMIN_LOGIN_ID and config.ADMIN_PASSWORD and config.ADMIN_TOKEN_SECRET)


def login(login_id: str, password: str, now: datetime) -> dict:
    """아이디·비밀번호가 맞으면 토큰을 준다. 틀린 쪽이 어디인지는 알려 주지 않는다."""
    # 둘 다 항상 비교한다(한쪽만 비교하면 응답 시간으로 아이디가 맞았는지 추측할 수 있다)
    id_ok = hmac.compare_digest(login_id.encode(), config.ADMIN_LOGIN_ID.encode())
    pw_ok = hmac.compare_digest(password.encode(), config.ADMIN_PASSWORD.encode())
    if not (is_configured() and id_ok and pw_ok):
        raise AppError(401, "UNAUTHORIZED", "아이디 또는 비밀번호가 올바르지 않아요")

    expires_at = now + TOKEN_TTL
    payload = {"sub": login_id, "exp": int(expires_at.timestamp())}
    return {
        "access_token": _sign(payload),
        "token_type": "bearer",
        "expires_at": expires_at.astimezone(KST).isoformat(timespec="seconds"),
    }


def verify(token: str, now: datetime) -> bool:
    """서명이 맞고 만료 전이면 True."""
    if not is_configured():
        return False
    try:
        body, signature = token.split(".")
        if not hmac.compare_digest(signature, _signature(body)):
            return False
        payload = json.loads(_b64decode(body))
        return payload["sub"] == config.ADMIN_LOGIN_ID and now.timestamp() < payload["exp"]
    except (ValueError, KeyError, TypeError):
        return False  # 모양이 틀린 토큰


def _sign(payload: dict) -> str:
    body = _b64encode(json.dumps(payload, separators=(",", ":")).encode())
    return f"{body}.{_signature(body)}"


def _signature(body: str) -> str:
    digest = hmac.new(config.ADMIN_TOKEN_SECRET.encode(), body.encode(), hashlib.sha256).digest()
    return _b64encode(digest)


def _b64encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def _b64decode(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


# ---------- 라우터에서 쓰는 의존성 ----------

Credentials = Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)]


def require_admin(credentials: Credentials) -> None:
    """상태 변경처럼 항상 로그인이 필요한 API."""
    if credentials is None or not verify(credentials.credentials, datetime.now(KST)):
        raise AppError(401, "UNAUTHORIZED", "관리자 로그인이 필요해요")


def require_admin_read(credentials: Credentials) -> None:
    """관리자 조회 API. ADMIN_READ_REQUIRES_AUTH가 false(B안)면 검사하지 않는다."""
    if config.ADMIN_READ_REQUIRES_AUTH:
        require_admin(credentials)
