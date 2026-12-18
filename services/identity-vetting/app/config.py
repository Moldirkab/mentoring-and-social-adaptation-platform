from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Service configuration, read from environment variables (and an optional .env file)."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://identity:identity@localhost:5433/identity_vetting"
    jwt_secret: str  # required: no default, so the service cannot start with a publicly known secret
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 15
    storage_dir: str = "./storage"
    max_upload_mb: int = 10

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024


@lru_cache
def get_settings() -> Settings:
    return Settings()
