"""Mentor self-registration and the applicant's own application and documents."""

import uuid
from pathlib import PurePath

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db
from app.dependencies import require_roles
from app.document_links import create_link, storage_unavailable
from app.errors import field_error
from app.models import (
    ApplicationStatus,
    DocumentOwner,
    DocumentType,
    MaritalStatus,
    MentorApplication,
    MentorDocument,
    MentorProfile,
    Role,
    User,
    expected_documents,
)
from app.schemas import (
    DocumentLink,
    DocumentOut,
    MentorMeResponse,
    MentorRegistrationRequest,
    MentorRegistrationResponse,
)
from app.security import hash_password
from app.storage import Storage, StorageError, StorageUnavailableError, get_storage

router = APIRouter(prefix="/api/v1/mentors", tags=["mentors"])

# Only the applicant (before or after approval) can use the /me endpoints.
mentor_only = require_roles(Role.MENTOR_CANDIDATE, Role.MENTOR)

# File signatures ("magic bytes") of the accepted document formats.
_SIGNATURES: list[tuple[bytes, str, str]] = [
    (b"%PDF-", "application/pdf", ".pdf"),
    (b"\xff\xd8\xff", "image/jpeg", ".jpg"),
    (b"\x89PNG\r\n\x1a\n", "image/png", ".png"),
]


def _detect_file_type(data: bytes) -> tuple[str, str] | None:
    for signature, content_type, extension in _SIGNATURES:
        if data.startswith(signature):
            return content_type, extension
    return None


def _get_own_application(user: User, db: Session) -> MentorApplication:
    application = db.scalar(select(MentorApplication).where(MentorApplication.mentor_id == user.id))
    if application is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Mentor application not found")
    return application


@router.post(
    "/register",
    response_model=MentorRegistrationResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register as a mentor applicant",
    responses={
        409: {"description": "An account with this email already exists"},
        422: {"description": "Validation failed (one message per invalid field)"},
    },
)
def register_mentor(body: MentorRegistrationRequest, db: Session = Depends(get_db)) -> MentorRegistrationResponse:
    """Create the account, the mentor profile and an application with status `PENDING`.

    The new account has the role `MENTOR_CANDIDATE`. It becomes `MENTOR` only after a
    coordinator approves the application (not part of this endpoint).

    Mentors do not belong to an organisation: any coordinator can review any application.
    """
    email_taken = HTTPException(
        status_code=status.HTTP_409_CONFLICT, detail="An account with this email already exists"
    )
    if db.scalar(select(User.id).where(User.email == body.email)) is not None:
        raise email_taken

    user = User(
        email=body.email,
        password_hash=hash_password(body.password),
        role=Role.MENTOR_CANDIDATE,
        organisation_id=None,
        first_name=body.first_name,
        last_name=body.last_name,
        patronymic=body.patronymic,
        birth_date=body.birth_date,
        phone=body.phone,
        city=body.city,
    )
    user.mentor_profile = MentorProfile(
        is_citizen_kz=body.is_citizen_kz,
        is_permanent_resident=body.is_permanent_resident,
        marital_status=body.marital_status,
        motivation=body.motivation,
        experience=body.experience,
        interests=body.interests,
        meeting_format=body.meeting_format,
        availability=body.availability,
    )
    application = MentorApplication(status=ApplicationStatus.PENDING)
    user.mentor_application = application

    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        # Two registrations with the same email at the same moment.
        db.rollback()
        raise email_taken

    return MentorRegistrationResponse(
        user_id=user.id,
        application_id=application.id,
        email=user.email,
        role=user.role,
        status=application.status,
    )


@router.get("/me", response_model=MentorMeResponse, summary="Get my mentor profile and application status")
def get_my_application(user: User = Depends(mentor_only), db: Session = Depends(get_db)) -> MentorMeResponse:
    application = _get_own_application(user, db)
    profile = user.mentor_profile
    uploaded = {d.document_type for d in application.documents}
    return MentorMeResponse(
        user_id=user.id,
        email=user.email,
        role=user.role,
        first_name=user.first_name,
        last_name=user.last_name,
        patronymic=user.patronymic,
        birth_date=user.birth_date,
        phone=user.phone,
        city=user.city,
        marital_status=profile.marital_status,
        motivation=profile.motivation,
        experience=profile.experience,
        interests=profile.interests,
        meeting_format=profile.meeting_format,
        availability=profile.availability,
        application_id=application.id,
        status=application.status,
        documents=[DocumentOut.model_validate(d) for d in application.documents],
        missing_documents=[t for t in expected_documents(profile.marital_status) if t not in uploaded],
    )


@router.post(
    "/me/documents",
    response_model=DocumentOut,
    status_code=status.HTTP_201_CREATED,
    summary="Upload an application document (PDF, JPG or PNG, up to 10 MB)",
    responses={
        409: {"description": "The application is no longer PENDING"},
        413: {"description": "File is larger than the allowed size"},
        415: {"description": "File is not a PDF, JPG or PNG"},
        422: {"description": "Empty file, unknown document type, or a spouse document from an unmarried applicant"},
        503: {"description": "The document storage is not available"},
    },
)
async def upload_document(
    document_type: DocumentType = Form(...),
    file: UploadFile = File(...),
    user: User = Depends(mentor_only),
    db: Session = Depends(get_db),
    storage: Storage = Depends(get_storage),
) -> DocumentOut:
    """Add a document to the applicant's own application.

    `SPOUSE_*` types are accepted only if the applicant is `MARRIED`.
    Uploading never changes the application status: approval is a coordinator's decision.
    """
    application = _get_own_application(user, db)
    if application.status != ApplicationStatus.PENDING:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Documents can only be uploaded while the application is PENDING",
        )

    if (
        document_type.owner == DocumentOwner.SPOUSE
        and user.mentor_profile.marital_status != MaritalStatus.MARRIED
    ):
        raise field_error("document_type", "Spouse documents are accepted only from married applicants")

    max_bytes = get_settings().max_upload_bytes
    # Read at most one byte more than allowed, so huge files are not loaded into memory.
    data = await file.read(max_bytes + 1)
    if len(data) == 0:
        raise field_error("file", "File is empty")
    if len(data) > max_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"File is larger than {get_settings().max_upload_mb} MB",
        )

    detected = _detect_file_type(data)
    if detected is None:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Only PDF, JPG and PNG files are accepted",
        )
    content_type, extension = detected

    # The key never contains user input, so a file name cannot reach other folders.
    document_id = uuid.uuid4()
    storage_key = f"mentor-applications/{application.id}/{document_id}{extension}"
    original_filename = PurePath(file.filename or "document").name[:255]

    try:
        await run_in_threadpool(storage.save, storage_key, data, content_type)
    except StorageUnavailableError:
        raise storage_unavailable()
    except StorageError:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Could not store the file")

    document = MentorDocument(
        id=document_id,
        application_id=application.id,
        document_type=document_type,
        original_filename=original_filename,
        content_type=content_type,
        size_bytes=len(data),
        storage_key=storage_key,
        uploaded_by_id=user.id,
    )
    db.add(document)
    try:
        db.commit()
    except Exception:
        db.rollback()
        await run_in_threadpool(storage.delete, storage_key)
        raise
    return DocumentOut.model_validate(document)


@router.get("/me/documents", response_model=list[DocumentOut], summary="List my uploaded documents")
def list_my_documents(user: User = Depends(mentor_only), db: Session = Depends(get_db)) -> list[DocumentOut]:
    application = _get_own_application(user, db)
    return [DocumentOut.model_validate(d) for d in application.documents]


@router.get(
    "/me/documents/{document_id}/link",
    response_model=DocumentLink,
    summary="Get a temporary link to my document",
    responses={
        404: {"description": "Document not found"},
        503: {"description": "The document storage is not available"},
    },
)
def get_my_document_link(
    document_id: uuid.UUID,
    response: Response,
    user: User = Depends(mentor_only),
    db: Session = Depends(get_db),
    storage: Storage = Depends(get_storage),
) -> DocumentLink:
    """The link expires after 5 minutes at most. Another applicant's document returns `404`."""
    application = _get_own_application(user, db)
    document = db.get(MentorDocument, document_id)
    if document is None or document.application_id != application.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")
    return create_link(document, storage, response)
