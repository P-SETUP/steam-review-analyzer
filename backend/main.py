
from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware

from backend.config import CORS_ORIGINS
from backend.errors import AppError, app_error_handler, validation_error_handler
from backend.routers import admin, games, recommendations, update_requests

# FastAPI 서버 생성
app = FastAPI(
    title="SETUP API",
    description="Steam 게임 리뷰 분석 서비스",
    version="0.1.0",

    # 현재 개발 단계에서는 OpenTelemetry 비활성화
    telemetry={
        "tracing": False,
        "metrics": False,
        "logs": False,
    }
)

# CORS: FE 개발 서버(다른 포트)에서 오는 요청을 브라우저가 막지 않도록 허용
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)

# AppError를 명세 1-9 형식({"error": {...}})으로 응답
app.add_exception_handler(AppError, app_error_handler)
app.add_exception_handler(RequestValidationError, validation_error_handler)

# API 라우터 등록
app.include_router(recommendations.router)
app.include_router(games.router)
app.include_router(update_requests.router)
app.include_router(admin.router)


# 기본 접속 테스트
@app.get("/")
def home():
    return {
        "message": "SETUP Backend is running!"
    }


# 서버 상태 확인
@app.get("/health")
def health_check():
    return {
        "status": "ok"
    }
