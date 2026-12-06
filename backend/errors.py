"""명세 1-9 형식의 오류 응답을 만든다."""

from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse


class AppError(Exception):
    """코드 어디서든 raise AppError(404, "GAME_NOT_FOUND", "...")로 쓴다."""

    def __init__(self, status_code: int, code: str, message: str):
        self.status_code = status_code
        self.code = code
        self.message = message


async def app_error_handler(request: Request, exc: AppError) -> JSONResponse:
    """AppError를 { "error": { "code", "message" } } 응답으로 바꾼다."""
    return _error_response(exc.status_code, exc.code, exc.message)


async def validation_error_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    """FastAPI가 자동으로 막은 잘못된 요청 값(없는 aspect_id, page=0 등)도 같은 형식으로 바꾼다.

    FastAPI 기본 형식은 {"detail": [...]}라서 명세 1-9와 다르다.
    """
    first = exc.errors()[0]
    field = first["loc"][-1]
    return _error_response(422, "INVALID_PARAMETER", f"요청 값이 올바르지 않아요: {field}")


def _error_response(status_code: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(status_code=status_code, content={"error": {"code": code, "message": message}})
