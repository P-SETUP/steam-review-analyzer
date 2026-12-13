"""환경마다 달라질 수 있는 설정값. 코드를 고치지 않고 환경변수로 바꾼다."""

import os
from pathlib import Path

# backend/ 폴더. 서버를 어느 위치에서 실행해도 파일을 찾을 수 있게 기준점으로 쓴다.
BASE_DIR = Path(__file__).parent

MOCKS_DIR = BASE_DIR / "mocks"
DATA_FILE = BASE_DIR / "data" / "reviews_labeled.json"

# "mock": mocks/ 폴더의 JSON을 그대로 응답 / "real": ai_data/의 AI 원본 파일로 응답을 만든다 (backend/real_data.py)
DATA_MODE = os.getenv("DATA_MODE", "mock")
if DATA_MODE not in ("mock", "real"):
    raise ValueError(f'DATA_MODE는 "mock" 또는 "real"이어야 해요 (지금 값: {DATA_MODE!r})')

# 실데이터 모드의 재료
AI_DATA_DIR = BASE_DIR.parent / "ai_data"  # AI 담당자가 올리는 게임별 세 파일: ai_data/{app_id}/
CATALOG_DIR = BASE_DIR / "catalog"  # AI가 주지 않는 것: 상점 정보(games.json), Steam 공지 스냅샷(steam_events/)
# 실데이터 모드에서 받은 업데이트 요청을 저장하는 파일 (git 제외 폴더라 PC마다 따로 쌓인다)
UPDATE_REQUESTS_FILE = BASE_DIR / "data" / "update_requests.json"

# 허용할 FE 주소. 여러 개면 쉼표로 구분 (예: "http://localhost:5173,https://setup.example.com")
CORS_ORIGINS = os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",")
