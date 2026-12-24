"""Short-lived signed links to private documents (NFR-16).

Callers must check that the user may see the document before calling create_link.
"""

from fastapi import HTTPException, Response, status

from app.config import get_settings
from app.models import MentorDocument
from app.schemas import DocumentLink
from app.storage import LinksNotSupportedError, Storage, StorageUnavailableError


def create_link(document: MentorDocument, storage: Storage, response: Response) -> DocumentLink:
    expires_in = get_settings().document_link_seconds
    try:
        if not storage.exists(document.storage_key):
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="The file is not in the storage")
        url = storage.signed_url(
            document.storage_key, document.original_filename, document.content_type, expires_in
        )
    except StorageUnavailableError:
        raise storage_unavailable()
    except LinksNotSupportedError:
        raise HTTPException(
            status_code=status.HTTP_501_NOT_IMPLEMENTED,
            detail="Document links need STORAGE_BACKEND=minio",
        )
    response.headers["Cache-Control"] = "no-store"
    return DocumentLink(url=url, expires_in=expires_in)


def storage_unavailable() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Document storage is not available. Try again later",
    )
