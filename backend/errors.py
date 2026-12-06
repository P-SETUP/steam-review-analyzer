"""명세 1-9 형식의 오류 응답을 만든다."""

from fastapi import Request
from fastapi.responses import JSONResponse


class AppError(Exception):
    """코드 어디서든 raise AppError(404, "GAME_NOT_FOUND", "...")로 쓴다."""

    def __init__(self, status_code: int, code: str, message: str):
        self.status_code = status_code
        self.code = code
        self.message = message


async def app_error_handler(request: Request, exc: AppError) -> JSONResponse:
    """AppError를 { "error": { "code", "message" } } 응답으로 바꾼다."""
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": {"code": exc.code, "message": exc.message}},
    )
