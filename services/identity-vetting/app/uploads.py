"""Checks for uploaded files, shared by all endpoints that accept documents."""

import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import PurePath

from fastapi import HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.config import get_settings
from app.document_links import storage_unavailable
from app.errors import field_error
from app.models import GraduateDocument, MentorDocument
from app.storage import Storage, StorageError, StorageUnavailableError

# File signatures ("magic bytes") of the accepted document formats.
_SIGNATURES: list[tuple[bytes, str, str]] = [
    (b"%PDF-", "application/pdf", ".pdf"),
    (b"\xff\xd8\xff", "image/jpeg", ".jpg"),
    (b"\x89PNG\r\n\x1a\n", "image/png", ".png"),
]


@dataclass(frozen=True)
class CheckedFile:
    data: bytes
    content_type: str
    extension: str
    original_filename: str


def read_document(file: UploadFile, field: str) -> CheckedFile:
    """Read a PDF, JPG or PNG file. The type is checked from the content, not from the name."""
    max_bytes = get_settings().max_upload_bytes
    # Read at most one byte more than allowed, so huge files are not loaded into memory.
    data = file.file.read(max_bytes + 1)
    if len(data) == 0:
        raise field_error(field, "File is empty")
    if len(data) > max_bytes:
        raise HTTPException(status_code=413, detail=f"File is larger than {get_settings().max_upload_mb} MB")

    for signature, content_type, extension in _SIGNATURES:
        if data.startswith(signature):
            name = PurePath(file.filename or "document").name[:255]
            return CheckedFile(data, content_type, extension, name)
    raise HTTPException(
        status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
        detail="Only PDF, JPG and PNG files are accepted",
    )


def store_document(file: CheckedFile, folder: str, document_id: uuid.UUID, storage: Storage) -> str:
    """Save the file and return its key.

    The key never contains user input, so a file name cannot reach other folders.
    """
    key = f"{folder}/{document_id}{file.extension}"
    try:
        storage.save(key, file.data, file.content_type)
    except StorageUnavailableError:
        raise storage_unavailable()
    except StorageError:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Could not store the file")
    return key


def delete_documents(documents: Sequence[MentorDocument | GraduateDocument], db: Session, storage: Storage) -> None:
    """Delete files first: if the storage fails, the records stay and the user can try again."""
    try:
        for document in documents:
            storage.delete(document.storage_key)
    except StorageError:
        raise storage_unavailable()
    for document in documents:
        db.delete(document)
