import logging
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException
from fastapi.concurrency import run_in_threadpool
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db
from app.errors import http_exception_handler, validation_exception_handler
from app.routers import admin, auth, coordinator, graduates, mentees, mentors, users
from app.storage import MinioStorage, StorageError, get_storage

logger = logging.getLogger("uvicorn.error")


@asynccontextmanager
async def lifespan(app: FastAPI):
    if get_settings().storage_backend == "minio":
        storage = get_storage()
        assert isinstance(storage, MinioStorage)
        try:
            await run_in_threadpool(storage.prepare)
        except StorageError:
            # Sign-in and registration still work; the bucket is prepared again on the next upload.
            logger.warning("Document storage is not available; uploads will fail until it is back")
    yield


app = FastAPI(
    title="Identity & Vetting Service",
    version="0.1.0",
    lifespan=lifespan,
    description=(
        "Registration, sign-in, role-based access control and mentor applications "
        "for the mentoring and social adaptation platform."
    ),
)

# Lets the web client on another address call the API from a browser. Sign-in uses the
# Authorization header, not cookies, so credentials are not allowed.
app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().allowed_origins,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)

app.add_exception_handler(RequestValidationError, validation_exception_handler)
app.add_exception_handler(HTTPException, http_exception_handler)

app.include_router(auth.router)
app.include_router(mentors.router)
app.include_router(coordinator.router)
app.include_router(admin.router)
app.include_router(mentees.router)
app.include_router(graduates.router)
app.include_router(users.router)


@app.get("/health", tags=["health"], summary="Service and database health")
def health(db: Session = Depends(get_db)) -> dict[str, str]:
    db.execute(text("SELECT 1"))
    return {"status": "ok", "database": "ok"}
