from functools import lru_cache

from app.config import get_settings
from app.storage.base import LinksNotSupportedError, Storage, StorageError, StorageUnavailableError
from app.storage.local import LocalStorage
from app.storage.minio import MinioStorage

__all__ = [
    "LinksNotSupportedError",
    "LocalStorage",
    "MinioStorage",
    "Storage",
    "StorageError",
    "StorageUnavailableError",
    "get_storage",
]


@lru_cache
def get_storage() -> Storage:
    """FastAPI dependency returning the storage backend chosen by STORAGE_BACKEND."""
    settings = get_settings()
    if settings.storage_backend == "minio":
        return MinioStorage(
            endpoint=settings.minio_endpoint,
            public_endpoint=settings.minio_public_endpoint,
            access_key=settings.minio_access_key,
            secret_key=settings.minio_secret_key,
            bucket=settings.minio_bucket,
            secure=settings.minio_secure,
        )
    return LocalStorage(settings.storage_dir)
