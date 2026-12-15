"""모든 테스트에 공통으로 적용하는 설정."""

import pytest

from backend import config

TEST_LOGIN_ID = "test-admin"
TEST_PASSWORD = "test-password"


@pytest.fixture(autouse=True)
def admin_settings(monkeypatch):
    """테스트용 관리자 계정을 넣는다.

    관리자 조회 API의 로그인 요구는 끈다(B안). 기존 조회 테스트가 토큰 없이 응답 내용을 검사하기 때문이다.
    로그인 요구를 켠 경우(A안, 기본값)는 tests/test_admin_auth.py가 직접 켜고 검사한다.
    """
    monkeypatch.setattr(config, "ADMIN_LOGIN_ID", TEST_LOGIN_ID)
    monkeypatch.setattr(config, "ADMIN_PASSWORD", TEST_PASSWORD)
    monkeypatch.setattr(config, "ADMIN_TOKEN_SECRET", "test-secret")
    monkeypatch.setattr(config, "ADMIN_READ_REQUIRES_AUTH", False)
