"""Storage interface for private documents.

The API only talks to this interface. The implementation (a local folder or MinIO)
is selected in app.storage.get_storage.
"""

from abc import ABC, abstractmethod


class StorageError(Exception):
    """Raised when a file cannot be stored or read."""


class StorageUnavailableError(StorageError):
    """Raised when the storage server cannot be reached or refuses the request."""


class LinksNotSupportedError(StorageError):
    """Raised when the storage cannot create signed links."""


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

    def signed_url(
        self, key: str, filename: str, content_type: str, expires_seconds: int, inline: bool = False
    ) -> str:
        """Return a temporary link that works without signing in.

        The browser downloads the file, or shows it if inline is true.
        """
        raise LinksNotSupportedError("This storage does not support signed links")
