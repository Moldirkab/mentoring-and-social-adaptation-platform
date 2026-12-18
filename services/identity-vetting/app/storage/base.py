"""Storage interface for private documents.

The API only talks to this interface. LocalStorage is used today; a MinIO (S3)
implementation can be added later and selected in app.storage.get_storage
without changing any endpoint.
"""

from abc import ABC, abstractmethod


class StorageError(Exception):
    """Raised when a file cannot be stored or read."""


class Storage(ABC):
    @abstractmethod
    def save(self, key: str, data: bytes, content_type: str) -> None:
        """Store data under key. Overwriting an existing key is not allowed."""

    @abstractmethod
    def read(self, key: str) -> bytes:
        """Return the stored data for key."""

    @abstractmethod
    def delete(self, key: str) -> None:
        """Remove the data for key. Missing keys are ignored."""

    @abstractmethod
    def exists(self, key: str) -> bool:
        """Return True if data is stored under key."""
