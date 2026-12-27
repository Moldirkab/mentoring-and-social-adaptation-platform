from functools import lru_cache
from typing import Literal

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Service configuration, read from environment variables (and an optional .env file)."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://identity:identity@localhost:5433/identity_vetting"
    jwt_secret: str  # required: no default, so the service cannot start with a publicly known secret
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 15
    temporary_password_hours: int = Field(default=72, ge=1)
    invitation_hours: int = Field(default=72, ge=1, le=72)  # FR-48: at most 72 hours
    email_verification_hours: int = Field(default=24, ge=1)
    password_reset_minutes: int = Field(default=60, ge=1, le=60)  # FR-14: at most 60 minutes
    max_upload_mb: int = 10
    cors_origins: str = ""  # comma-separated addresses of web clients; empty means none

    web_url: str = "http://localhost:3000"  # address of the web client, used in links in emails
    smtp_host: str = ""  # empty means that emails are not sent
    smtp_port: int = 587
    smtp_security: Literal["starttls", "tls", "none"] = "starttls"  # "none" only for a local test server
    smtp_username: str = ""
    smtp_password: str = ""
    email_from: str = "Guiding Star <no-reply@example.org>"

    storage_backend: Literal["local", "minio"] = "local"
    storage_dir: str = "./storage"  # used by the local backend
    minio_endpoint: str = "localhost:9000"
    minio_public_endpoint: str | None = None  # address used in links, if it differs from minio_endpoint
    minio_access_key: str = ""
    minio_secret_key: str = ""
    minio_bucket: str = "mentor-documents"
    minio_secure: bool = False  # True for HTTPS
    document_link_seconds: int = Field(default=300, ge=1, le=300)  # NFR-16: at most 5 minutes

    @model_validator(mode="after")
    def _minio_needs_keys(self) -> "Settings":
        if self.storage_backend == "minio" and not (self.minio_access_key and self.minio_secret_key):
            raise ValueError("STORAGE_BACKEND=minio needs MINIO_ACCESS_KEY and MINIO_SECRET_KEY")
        return self

    @property
    def allowed_origins(self) -> list[str]:
        return [origin.strip().rstrip("/") for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024


@lru_cache
def get_settings() -> Settings:
    return Settings()
