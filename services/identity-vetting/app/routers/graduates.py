"""Self-registration of graduates aged 18-23 and their own application and documents."""

import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db import get_db
from app.dependencies import require_roles
from app.document_links import Disposition, create_link
from app.email_links import create_link as create_email_link, send_first_verification
from app.errors import field_error
from app.mail import Mailer, get_mailer
from app.models import (
    ApplicationStatus,
    GraduateApplication,
    GraduateDocument,
    GraduateDocumentType,
    LinkPurpose,
    Role,
    User,
    utcnow,
)
from app.schemas import (
    DocumentLink,
    GraduateAnswers,
    GraduateApplicationOut,
    GraduateDocumentOut,
    GraduateRegistrationRequest,
    GraduateRegistrationResponse,
)
from app.security import hash_password
from app.storage import Storage, get_storage
from app.uploads import delete_documents, read_document, store_document

router = APIRouter(prefix="/api/v1/graduates", tags=["graduates"])

# Only the graduate (before or after approval) can use the /me endpoints.
graduate_only = require_roles(Role.GRADUATE_CANDIDATE, Role.MENTEE_GRADUATE)

# Answers stored in the application; all others are stored in the account.
_APPLICATION_FIELDS = {"institution_name", "graduation_year"}

# Version of the consent text for graduates. The registration page must show the text of this version;
# change both together, so that it is always known what a person agreed to.
CONSENT_VERSION = "graduate-2026-12-27"

# Enough for photos of several pages, and stops one account from filling the storage.
MAX_DOCUMENTS = 10

# After a rejection the graduate can correct the application and submit it again.
_EDITABLE = {ApplicationStatus.DRAFT, ApplicationStatus.REJECTED}

_locked = {409: {"description": "The application is being reviewed or has been approved"}}
_no_storage = {503: {"description": "The document storage is not available"}}


def _not_found(what: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"{what} not found")


def _get_own_application(user: User, db: Session) -> GraduateApplication:
    application = db.scalar(select(GraduateApplication).where(GraduateApplication.graduate_id == user.id))
    if application is None:
        raise _not_found("Graduate application")
    return application


def _lock_own_editable(user: User, db: Session) -> GraduateApplication:
    """The application, locked until the end of the transaction, if the graduate may change it now."""
    application = db.scalar(
        select(GraduateApplication)
        .where(GraduateApplication.graduate_id == user.id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if application is None:
        raise _not_found("Graduate application")
    if application.status not in _EDITABLE:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="The application has been submitted and can no longer be changed",
        )
    return application


def _get_own_document(document_id: uuid.UUID, application: GraduateApplication, db: Session) -> GraduateDocument:
    document = db.get(GraduateDocument, document_id)
    if document is None or document.application_id != application.id:
        raise _not_found("Document")
    return document


@router.post(
    "/register",
    response_model=GraduateRegistrationResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create an account and a draft application of a graduate",
    responses={
        409: {"description": "An account with this email already exists"},
        422: {"description": "Validation failed (one message per invalid field)"},
    },
)
def register_graduate(
    body: GraduateRegistrationRequest, db: Session = Depends(get_db), mailer: Mailer = Depends(get_mailer)
) -> GraduateRegistrationResponse:
    """For graduates of orphanages and boarding schools aged 18-23.

    The graduate opens the link from the email, signs in, uploads proof and submits the application. The role is
    `GRADUATE_CANDIDATE` until a coordinator approves it, then `MENTEE_GRADUATE`.

    Children under 18 are registered only by staff of their institution.
    """
    email_taken = HTTPException(
        status_code=status.HTTP_409_CONFLICT, detail="An account with this email already exists"
    )
    if db.scalar(select(User.id).where(User.email == body.email)) is not None:
        raise email_taken

    user = User(
        email=body.email,
        password_hash=hash_password(body.password),
        email_verified=False,
        role=Role.GRADUATE_CANDIDATE,
        first_name=body.first_name,
        last_name=body.last_name,
        patronymic=body.patronymic,
        birth_date=body.birth_date,
        phone=body.phone,
        city=body.city,
    )
    application = GraduateApplication(
        institution_name=body.institution_name,
        graduation_year=body.graduation_year,
        consent_given_at=utcnow(),
        consent_version=CONSENT_VERSION,
    )
    user.graduate_application = application
    token = create_email_link(user, LinkPurpose.VERIFY_EMAIL)
    db.add(user)
    try:
        db.commit()
    except IntegrityError:  # two registrations with the same email at the same moment
        db.rollback()
        raise email_taken
    return GraduateRegistrationResponse(
        user_id=user.id,
        application_id=application.id,
        email=user.email,
        role=user.role,
        status=application.status,
        email_sent=send_first_verification(user, token, db, mailer),
    )


@router.get("/me", response_model=GraduateApplicationOut, summary="Get my application, its status and documents")
def get_my_application(
    user: User = Depends(graduate_only), db: Session = Depends(get_db)
) -> GraduateApplicationOut:
    return GraduateApplicationOut.from_application(_get_own_application(user, db))


@router.put(
    "/me",
    response_model=GraduateApplicationOut,
    summary="Change the answers of my application",
    responses={**_locked, 422: {"description": "Validation failed (one message per invalid field)"}},
)
def update_my_application(
    body: GraduateAnswers, user: User = Depends(graduate_only), db: Session = Depends(get_db)
) -> GraduateApplicationOut:
    """Replace all answers of a draft or a rejected application. The email and password are not changed here."""
    application = _lock_own_editable(user, db)
    for field, value in body.model_dump().items():
        setattr(application if field in _APPLICATION_FIELDS else user, field, value)
    db.commit()
    return GraduateApplicationOut.from_application(application)


@router.post(
    "/me/submit",
    response_model=GraduateApplicationOut,
    summary="Submit my application for review",
    responses={**_locked, 422: {"description": "No document has been uploaded"}},
)
def submit_my_application(
    user: User = Depends(graduate_only), db: Session = Depends(get_db)
) -> GraduateApplicationOut:
    """Needs at least one document. Also submits a corrected application again after a rejection."""
    application = _lock_own_editable(user, db)
    if not application.documents:
        raise field_error("documents", "Upload at least one document that proves where you lived or studied")
    application.status = ApplicationStatus.PENDING
    application.submitted_at = utcnow()
    db.commit()
    return GraduateApplicationOut.from_application(application)


@router.post(
    "/me/documents",
    response_model=GraduateDocumentOut,
    status_code=status.HTTP_201_CREATED,
    summary="Upload a document (PDF, JPG or PNG, up to 10 MB)",
    responses={
        409: {"description": f"The application cannot be changed now, or it already has {MAX_DOCUMENTS} documents"},
        413: {"description": "File is larger than the allowed size"},
        415: {"description": "File is not a PDF, JPG or PNG"},
        422: {"description": "Empty file or unknown document type"},
        **_no_storage,
    },
)
def upload_document(
    document_type: GraduateDocumentType = Form(...),
    file: UploadFile = File(...),
    user: User = Depends(graduate_only),
    db: Session = Depends(get_db),
    storage: Storage = Depends(get_storage),
) -> GraduateDocumentOut:
    checked = read_document(file, "file")
    application = _lock_own_editable(user, db)
    if len(application.documents) >= MAX_DOCUMENTS:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail=f"An application can have up to {MAX_DOCUMENTS} documents"
        )

    document_id = uuid.uuid4()
    storage_key = store_document(checked, f"graduate-applications/{application.id}", document_id, storage)
    document = GraduateDocument(
        id=document_id,
        application_id=application.id,
        document_type=document_type,
        original_filename=checked.original_filename,
        content_type=checked.content_type,
        size_bytes=len(checked.data),
        storage_key=storage_key,
    )
    db.add(document)
    try:
        db.commit()
    except Exception:
        db.rollback()
        storage.delete(storage_key)
        raise
    return GraduateDocumentOut.model_validate(document)


@router.get(
    "/me/documents/{document_id}/link",
    response_model=DocumentLink,
    summary="Get a temporary link to my document",
    responses={404: {"description": "Document not found"}, **_no_storage},
)
def get_my_document_link(
    document_id: uuid.UUID,
    response: Response,
    disposition: Disposition = "attachment",
    user: User = Depends(graduate_only),
    db: Session = Depends(get_db),
    storage: Storage = Depends(get_storage),
) -> DocumentLink:
    """`disposition=inline` shows the file in the browser, `attachment` downloads it."""
    document = _get_own_document(document_id, _get_own_application(user, db), db)
    return create_link(document, storage, response, disposition)


@router.delete(
    "/me/documents/{document_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a document from my application",
    responses={404: {"description": "Document not found"}, **_locked, **_no_storage},
)
def delete_my_document(
    document_id: uuid.UUID,
    user: User = Depends(graduate_only),
    db: Session = Depends(get_db),
    storage: Storage = Depends(get_storage),
) -> None:
    application = _lock_own_editable(user, db)
    delete_documents([_get_own_document(document_id, application, db)], db, storage)
    db.commit()
