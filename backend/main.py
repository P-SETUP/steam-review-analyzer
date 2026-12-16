
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware

from backend import auth, config, real_data
from backend.config import AI_DATA_DIR, CORS_ORIGINS, DATA_MODE
from backend.errors import AppError, app_error_handler, validation_error_handler
from backend.routers import admin, games, recommendations, update_requests

log = logging.getLogger("uvicorn.error")


@asynccontextmanager
async def lifespan(app: FastAPI):
    """서버가 켜질 때 한 번 실행된다 (yield 앞 = 시작할 때, 뒤 = 끌 때).

    real 모드면 실데이터를 미리 만들어 둔다. 안 하면 첫 사용자 요청이 몇 초 걸리고,
    데이터 오류도 그 요청이 올 때까지 로그에 안 보인다. mock 모드는 할 일 없음.
    """
    if DATA_MODE == "real" and not real_data.games():
        log.warning("[real] 반영된 게임이 0개예요. AI_DATA_DIR(%s)가 맞는지 확인하세요 → 모든 게임 API가 404", AI_DATA_DIR)
    if not auth.is_configured():
        log.warning("[admin] ADMIN_LOGIN_ID·ADMIN_PASSWORD·ADMIN_TOKEN_SECRET 중 비어 있는 값이 있어 관리자 로그인이 항상 실패해요")
    if not config.ADMIN_READ_REQUIRES_AUTH:
        log.warning("[admin] ADMIN_READ_REQUIRES_AUTH=false: 관리자 조회 API를 로그인 없이 누구나 볼 수 있어요 (발표용 임시 설정, 공개 배포 전에 끌 것)")
    yield


# FastAPI 서버 생성
app = FastAPI(
    lifespan=lifespan,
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
