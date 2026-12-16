"""관리자 로그인·요청 상태 변경 (docs/admin-api-spec.md).

mock 모드 기준. 상태를 바꾸면 메모리의 요청 목록이 바뀌므로 테스트마다 처음 상태로 되돌린다.
real 모드에서 파일에 남는지는 test_real_mode.py가 본다.
"""

import base64
import json
from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from backend import auth, config, repository
from backend.config import MOCKS_DIR
from backend.constants import KST
from backend.main import app
from tests.conftest import TEST_LOGIN_ID, TEST_PASSWORD

client = TestClient(app)

READ_URLS = ["/api/admin/game-updates", "/api/admin/update-requests"]


@pytest.fixture(autouse=True)
def fresh_requests():
    repository.reset_update_requests()
    yield
    repository.reset_update_requests()


@pytest.fixture
def read_auth_on(monkeypatch):
    monkeypatch.setattr(config, "ADMIN_READ_REQUIRES_AUTH", True)


def _seed() -> list[dict]:
    return json.loads((MOCKS_DIR / "admin/update-requests.json").read_text(encoding="utf-8"))


def _token() -> str:
    res = client.post("/api/admin/login", json={"login_id": TEST_LOGIN_ID, "password": TEST_PASSWORD})
    assert res.status_code == 200
    return res.json()["access_token"]


def _auth(token: str | None = None) -> dict:
    return {"Authorization": f"Bearer {token or _token()}"}


def _patch(request_id: str, status: str, headers: dict | None = None):
    return client.patch(f"/api/admin/update-requests/{request_id}", json={"status": status},
                        headers=_auth() if headers is None else headers)


def _assert_unauthorized(res):
    assert res.status_code == 401
    assert res.json() == {"error": {"code": "UNAUTHORIZED", "message": "관리자 로그인이 필요해요"}}


# ---------- 설정 ----------

def test_read_auth_default_is_on(monkeypatch):
    """코드 기본값은 A안(조회도 로그인 필요). 테스트는 conftest에서 끄므로 환경변수 해석을 직접 본다."""
    monkeypatch.delenv("ADMIN_READ_REQUIRES_AUTH", raising=False)
    assert config._bool_env("ADMIN_READ_REQUIRES_AUTH", True) is True
    monkeypatch.setenv("ADMIN_READ_REQUIRES_AUTH", "false")
    assert config._bool_env("ADMIN_READ_REQUIRES_AUTH", True) is False
    monkeypatch.setenv("ADMIN_READ_REQUIRES_AUTH", "flase")  # 오타는 서버가 켜지지 않게
    with pytest.raises(ValueError):
        config._bool_env("ADMIN_READ_REQUIRES_AUTH", True)


# ---------- 로그인 ----------

def test_login_returns_bearer_token_valid_for_8_hours():
    before = datetime.now(KST)
    body = client.post("/api/admin/login", json={"login_id": TEST_LOGIN_ID, "password": TEST_PASSWORD}).json()
    assert body["token_type"] == "bearer" and body["access_token"]
    assert body["expires_at"].endswith("+09:00")
    expires_at = datetime.fromisoformat(body["expires_at"])
    assert timedelta(hours=8) - timedelta(seconds=5) <= expires_at - before <= timedelta(hours=8, seconds=5)


@pytest.mark.parametrize("login_id, password", [
    (TEST_LOGIN_ID, "wrong"),
    ("wrong", TEST_PASSWORD),
    ("", ""),
])
def test_login_wrong_credentials_same_message(login_id: str, password: str):
    res = client.post("/api/admin/login", json={"login_id": login_id, "password": password})
    assert res.status_code == 401
    assert res.json() == {"error": {"code": "UNAUTHORIZED", "message": "아이디 또는 비밀번호가 올바르지 않아요"}}


def test_login_missing_field_is_422():
    res = client.post("/api/admin/login", json={"login_id": TEST_LOGIN_ID})
    assert res.status_code == 422
    assert res.json()["error"]["code"] == "INVALID_PARAMETER"


@pytest.mark.parametrize("name", ["ADMIN_LOGIN_ID", "ADMIN_PASSWORD", "ADMIN_TOKEN_SECRET"])
def test_login_always_fails_when_not_configured(monkeypatch, name: str):
    """환경변수가 하나라도 없으면 빈 값으로 로그인되는 일 없이 항상 실패한다."""
    monkeypatch.setattr(config, name, "")
    for login_id, password in [(TEST_LOGIN_ID, TEST_PASSWORD), ("", "")]:
        res = client.post("/api/admin/login", json={"login_id": login_id, "password": password})
        assert res.status_code == 401


# ---------- 토큰 검사 ----------

def test_patch_requires_token():
    request_id = _seed()[0]["request_id"]
    _assert_unauthorized(_patch(request_id, "done", headers={}))
    _assert_unauthorized(_patch(request_id, "done", headers={"Authorization": "Bearer not-a-token"}))
    _assert_unauthorized(_patch(request_id, "done", headers={"Authorization": _token()}))  # Bearer 없음


def test_tampered_token_is_rejected():
    body, signature = _token().split(".")
    payload = json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)))
    payload["exp"] += 3600 * 24 * 365  # 만료 시각을 늘려도 서명이 안 맞는다
    forged = base64.urlsafe_b64encode(json.dumps(payload).encode()).rstrip(b"=").decode()
    _assert_unauthorized(_patch(_seed()[0]["request_id"], "done", headers=_auth(f"{forged}.{signature}")))


def test_expired_token_is_rejected():
    token = _token()
    assert auth.verify(token, datetime.now(KST))
    assert not auth.verify(token, datetime.now(KST) + timedelta(hours=8, seconds=1))


def test_token_from_other_secret_is_rejected(monkeypatch):
    token = _token()
    monkeypatch.setattr(config, "ADMIN_TOKEN_SECRET", "rotated-secret")  # 비밀값을 바꾸면 기존 토큰은 무효
    _assert_unauthorized(_patch(_seed()[0]["request_id"], "done", headers=_auth(token)))


@pytest.mark.parametrize("url", READ_URLS)
def test_read_apis_open_when_read_auth_off(url: str):
    """B안: 조회는 토큰 없이 된다."""
    assert client.get(url).status_code == 200


@pytest.mark.parametrize("url", READ_URLS)
def test_read_apis_need_token_when_read_auth_on(read_auth_on, url: str):
    """A안(기본값): 조회도 토큰이 필요하다."""
    _assert_unauthorized(client.get(url))
    assert client.get(url, headers=_auth()).status_code == 200


def test_patch_needs_token_even_when_read_auth_off():
    _assert_unauthorized(_patch(_seed()[0]["request_id"], "done", headers={}))


def test_user_apis_need_no_token(read_auth_on):
    assert client.get("/api/games/578080").status_code == 200
    assert client.post("/api/games/578080/update-requests").status_code in (200, 201)


# ---------- 상태 변경 ----------

def _first(status: str) -> dict:
    return next(r for r in _seed() if r["status"] == status)


def test_patch_changes_status_and_returns_list_item():
    target = _first("pending")
    res = _patch(target["request_id"], "progress")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "progress"
    assert set(body) == {"request_id", "app_id", "name_ko", "requested_at", "requester_type", "status"}

    listed = client.get("/api/admin/update-requests", params={"page_size": 50}).json()["items"]
    assert next(i for i in listed if i["request_id"] == target["request_id"]) == body


def test_patch_done_lowers_open_kpi():
    before = client.get("/api/admin/game-updates").json()["kpi"]["open_request_count"]
    assert _patch(_first("pending")["request_id"], "done").status_code == 200
    assert client.get("/api/admin/game-updates").json()["kpi"]["open_request_count"] == before - 1


def test_patch_any_direction_and_same_value():
    request_id = _first("pending")["request_id"]
    for status in ["done", "pending", "progress", "progress", "pending"]:
        res = _patch(request_id, status)
        assert res.status_code == 200 and res.json()["status"] == status


def test_patch_reopen_conflicts_when_game_has_other_open_request():
    seed = _seed()
    open_games = {r["app_id"] for r in seed if r["status"] in ("pending", "progress")}
    target = next(r for r in seed if r["status"] == "done" and r["app_id"] not in open_games)
    token = _token()
    # 같은 게임에 새 요청이 생긴 상황을 만든다
    created = client.post(f"/api/games/{target['app_id']}/update-requests").json()
    assert created["is_duplicate"] is False  # 전제: 이 게임에 미처리 요청이 없었다

    for status in ("pending", "progress"):
        res = _patch(target["request_id"], status, headers=_auth(token))
        assert res.status_code == 409
        assert res.json()["error"]["code"] == "CONFLICT"
    assert _patch(target["request_id"], "done", headers=_auth(token)).status_code == 200  # done 유지는 된다

    # 새 요청을 끝내면 다시 열 수 있다
    assert _patch(created["request_id"], "done", headers=_auth(token)).status_code == 200
    assert _patch(target["request_id"], "pending", headers=_auth(token)).status_code == 200


def test_patch_unknown_request_is_404():
    res = _patch("00000000-0000-0000-0000-000000000000", "done")
    assert res.status_code == 404
    assert res.json()["error"]["code"] == "REQUEST_NOT_FOUND"


@pytest.mark.parametrize("payload", [{"status": "closed"}, {}, {"state": "done"}])
def test_patch_invalid_status_is_422(payload: dict):
    res = client.patch(f"/api/admin/update-requests/{_seed()[0]['request_id']}", json=payload, headers=_auth())
    assert res.status_code == 422
    assert res.json()["error"]["code"] == "INVALID_PARAMETER"
