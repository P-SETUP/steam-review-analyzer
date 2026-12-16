"""환경마다 달라질 수 있는 설정값. 코드를 고치지 않고 환경변수로 바꾼다."""

import os
from pathlib import Path

# backend/ 폴더. 서버를 어느 위치에서 실행해도 파일을 찾을 수 있게 기준점으로 쓴다.
BASE_DIR = Path(__file__).parent
REPO_DIR = BASE_DIR.parent  # 저장소 최상위


def _path_env(name: str, default: Path) -> Path:
    """환경변수 name에 경로가 있으면 그 경로를, 없거나 빈 값이면 default를 쓴다.

    Docker·클라우드에서 데이터를 코드 밖(마운트한 폴더)에 둘 때 쓴다.
    상대경로는 실행 위치가 아니라 저장소 최상위 기준으로 해석한다 (어디서 켜도 같은 폴더를 가리키게).
    """
    value = os.getenv(name)
    if not value:
        return default
    path = Path(value).expanduser()
    return path if path.is_absolute() else REPO_DIR / path


MOCKS_DIR = BASE_DIR / "mocks"
DATA_FILE = BASE_DIR / "data" / "reviews_labeled.json"

# "mock": mocks/ 폴더의 JSON을 그대로 응답 / "real": ai_data/의 AI 원본 파일로 응답을 만든다 (backend/real_data.py)
DATA_MODE = os.getenv("DATA_MODE", "mock")
if DATA_MODE not in ("mock", "real"):
    raise ValueError(f'DATA_MODE는 "mock" 또는 "real"이어야 해요 (지금 값: {DATA_MODE!r})')

# 실데이터 모드의 재료. 환경변수를 주지 않으면 저장소 안의 기본 위치를 쓴다 (로컬 개발은 설정할 것 없음)
# AI 담당자가 올리는 게임별 세 파일: ai_data/{app_id}/
AI_DATA_DIR = _path_env("AI_DATA_DIR", REPO_DIR / "ai_data")
# AI가 주지 않는 것: 상점 정보(games.json), Steam 공지 스냅샷(steam_events/)
CATALOG_DIR = _path_env("CATALOG_DIR", BASE_DIR / "catalog")
# 실데이터 모드에서 받은 업데이트 요청을 저장하는 파일 (기본 위치는 git 제외 폴더라 PC마다 따로 쌓인다)
UPDATE_REQUESTS_FILE = _path_env("UPDATE_REQUESTS_FILE", BASE_DIR / "data" / "update_requests.json")

# 허용할 FE 주소. 여러 개면 쉼표로 구분 (예: "http://localhost:5173,https://setup.example.com")
# 쉼표 뒤 공백("a, b")이나 끝의 쉼표가 있어도 주소가 깨지지 않게 다듬는다
CORS_ORIGINS = [o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",") if o.strip()]


def _bool_env(name: str, default: bool) -> bool:
    """true/false(1/0, yes/no)만 받는다. 오타로 보안 설정이 조용히 바뀌지 않도록 다른 값이면 서버가 켜지지 않는다."""
    value = os.getenv(name)
    if value is None or value.strip() == "":
        return default
    value = value.strip().lower()
    if value in ("true", "1", "yes"):
        return True
    if value in ("false", "0", "no"):
        return False
    raise ValueError(f"{name}는 true 또는 false여야 해요 (지금 값: {value!r})")


# ---- 관리자 로그인 (docs/admin-api-spec.md) ----
# 관리자 계정 1개와 토큰 서명용 비밀값. 셋 중 하나라도 비어 있으면 로그인이 항상 실패한다.
# 비밀값이라 코드·git에 넣지 않는다. 로컬에서는 .env(git 제외)나 실행 명령 앞에 붙여서 준다.
ADMIN_LOGIN_ID = os.getenv("ADMIN_LOGIN_ID", "")
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "")
ADMIN_TOKEN_SECRET = os.getenv("ADMIN_TOKEN_SECRET", "")
# 관리자 조회 API(GET 2개)에도 로그인을 요구할지. 기본 true(A안).
# false(B안)는 발표용 임시 설정이다. 이때도 상태 변경(PATCH)은 항상 로그인이 필요하다.
ADMIN_READ_REQUIRES_AUTH = _bool_env("ADMIN_READ_REQUIRES_AUTH", True)
