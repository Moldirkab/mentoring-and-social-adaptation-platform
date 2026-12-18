from functools import lru_cache

from app.config import get_settings
from app.storage.base import Storage, StorageError
from app.storage.local import LocalStorage

__all__ = ["Storage", "StorageError", "LocalStorage", "get_storage"]


@lru_cache
def get_storage() -> Storage:
    """FastAPI dependency returning the configured storage backend.

    To switch to MinIO later, add a MinioStorage(Storage) class and return it here
    based on a setting such as STORAGE_BACKEND=minio.
    """
    return LocalStorage(get_settings().storage_dir)
