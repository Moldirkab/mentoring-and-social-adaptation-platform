"""Consistent error responses.

Validation errors are returned as:
    {"detail": "Validation failed", "errors": [{"field": "birth_date", "message": "..."}]}
"""

from fastapi import HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse


def _field_name(loc: tuple) -> str:
    # Drop the "body" / "query" / "path" prefix FastAPI adds.
    parts = [str(p) for p in loc if p not in ("body", "query", "path", "form")]
    return ".".join(parts) or "request"


def _clean_message(message: str) -> str:
    # Pydantic prefixes errors from custom validators with "Value error, ".
    return message.removeprefix("Value error, ")


async def validation_exception_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    errors = [
        {"field": _field_name(tuple(err.get("loc", ()))), "message": _clean_message(err.get("msg", ""))}
        for err in exc.errors()
    ]
    return JSONResponse(
        status_code=422,
        content={"detail": "Validation failed", "errors": errors},
    )


def field_error(field: str, message: str) -> HTTPException:
    """A 422 error for one field, in the same shape as request validation errors."""
    return HTTPException(
        status_code=422,
        detail={"detail": "Validation failed", "errors": [{"field": field, "message": message}]},
    )


async def http_exception_handler(request: Request, exc: HTTPException) -> JSONResponse:
    # field_error() puts the full body in detail; other errors keep FastAPI's {"detail": "..."}.
    content = exc.detail if isinstance(exc.detail, dict) else {"detail": exc.detail}
    return JSONResponse(status_code=exc.status_code, content=content, headers=exc.headers)
