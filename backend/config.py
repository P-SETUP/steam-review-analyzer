"""환경마다 달라질 수 있는 설정값. 코드를 고치지 않고 환경변수로 바꾼다."""

import os
from pathlib import Path

# backend/ 폴더. 서버를 어느 위치에서 실행해도 파일을 찾을 수 있게 기준점으로 쓴다.
BASE_DIR = Path(__file__).parent

MOCKS_DIR = BASE_DIR / "mocks"
DATA_FILE = BASE_DIR / "data" / "reviews_labeled.json"

# "mock": mocks/ 폴더의 JSON을 그대로 응답 / "real": 실데이터로 계산
DATA_MODE = os.getenv("DATA_MODE", "mock")

# 허용할 FE 주소. 여러 개면 쉼표로 구분 (예: "http://localhost:5173,https://setup.example.com")
CORS_ORIGINS = os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",")
