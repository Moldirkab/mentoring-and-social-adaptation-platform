"""Mentor self-registration and the applicant's own application and documents."""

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
    DocumentOwner,
    DocumentType,
    LinkPurpose,
    MaritalStatus,
    MentorApplication,
    MentorDocument,
    MentorProfile,
    Role,
    User,
    utcnow,
)
from app.schemas import (
    DocumentLink,
    DocumentOut,
    MentorAnswers,
    MentorMeResponse,
    MentorRegistrationRequest,
    MentorRegistrationResponse,
    missing_documents,
)
from app.security import hash_password
from app.storage import Storage, get_storage
from app.uploads import delete_documents, read_document, store_document

router = APIRouter(prefix="/api/v1/mentors", tags=["mentors"])

# Only the applicant (before or after approval) can use the /me endpoints.
mentor_only = require_roles(Role.MENTOR_CANDIDATE, Role.MENTOR)

# Answers stored in the account; all others are stored in the mentor profile.
_USER_FIELDS = {"first_name", "last_name", "patronymic", "birth_date", "phone", "city"}

# A rejected application can be corrected and submitted again.
_EDITABLE = {ApplicationStatus.DRAFT, ApplicationStatus.REJECTED}

# Date of the consent text shown to applicants (frontend/src/locales, "consent.text").
# Change it together with the text, so that it is always known what a person agreed to.
CONSENT_VERSION = "2026-12-27"


def _get_own_application(user: User, db: Session) -> MentorApplication:
    application = db.scalar(select(MentorApplication).where(MentorApplication.mentor_id == user.id))
    if application is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Mentor application not found")
    return application


def _lock_own_editable(user: User, db: Session) -> MentorApplication:
    """The applicant's draft or rejected application, locked until the end of the transaction.

    The lock makes changes and submission of one application run one after another, so nothing
    can change in the middle of a submission and it cannot be submitted twice.
    Use it only in normal (not async) endpoints: waiting for the lock would block the event loop.
    """
    application = db.scalar(
        select(MentorApplication)
        .where(MentorApplication.mentor_id == user.id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if application is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Mentor application not found")
    if application.status not in _EDITABLE:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="The application has been submitted and can no longer be changed",
        )
    return application


@router.post(
    "/register",
    response_model=MentorRegistrationResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create an account and a draft mentor application",
    responses={
        409: {"description": "An account with this email already exists"},
        422: {"description": "Validation failed (one message per invalid field)"},
    },
)
def register_mentor(
    body: MentorRegistrationRequest, db: Session = Depends(get_db), mailer: Mailer = Depends(get_mailer)
) -> MentorRegistrationResponse:
    """Create the account, the mentor profile and an application with status `DRAFT`.

    The applicant opens the link from the email, signs in, uploads the documents and submits the application.

    The new account has the role `MENTOR_CANDIDATE`. It becomes `MENTOR` only after a
    coordinator approves the application.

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
        email_verified=False,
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
        separated_from_spouse=body.separated_from_spouse,
        motivation=body.motivation,
        experience=body.experience,
        education_and_skills=body.education_and_skills,
        interests=body.interests,
        meeting_format=body.meeting_format,
        availability=body.availability,
    )
    application = MentorApplication(
        status=ApplicationStatus.DRAFT, consent_given_at=utcnow(), consent_version=CONSENT_VERSION
    )
    user.mentor_application = application

    token = create_email_link(user, LinkPurpose.VERIFY_EMAIL)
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
        email_sent=send_first_verification(user, token, db, mailer),
    )


@router.get("/me", response_model=MentorMeResponse, summary="Get my mentor profile and application status")
def get_my_application(user: User = Depends(mentor_only), db: Session = Depends(get_db)) -> MentorMeResponse:
    return MentorMeResponse.from_application(_get_own_application(user, db))


@router.put(
    "/me",
    response_model=MentorMeResponse,
    summary="Change the answers of my draft or rejected application",
    responses={
        409: {"description": "The application has already been submitted"},
        422: {"description": "Validation failed (one message per invalid field)"},
        503: {"description": "The document storage is not available"},
    },
)
def update_my_draft(
    body: MentorAnswers,
    user: User = Depends(mentor_only),
    db: Session = Depends(get_db),
    storage: Storage = Depends(get_storage),
) -> MentorMeResponse:
    """Replace all answers. The email, the password and the consent are not changed here.

    If the applicant is no longer `MARRIED`, the spouse's documents are deleted: they are
    another person's sensitive data and are not needed any more.
    """
    application = _lock_own_editable(user, db)
    if body.marital_status != MaritalStatus.MARRIED:
        delete_documents([d for d in application.documents if d.owner == DocumentOwner.SPOUSE], db, storage)

    for field, value in body.model_dump().items():
        target = user if field in _USER_FIELDS else user.mentor_profile
        setattr(target, field, value)
    db.commit()
    db.refresh(application)
    return MentorMeResponse.from_application(application)


@router.post(
    "/me/submit",
    response_model=MentorMeResponse,
    summary="Submit my application for review",
    responses={
        409: {"description": "The application has already been submitted"},
        422: {"description": "Required documents are missing (one error per document)"},
    },
)
def submit_my_application(user: User = Depends(mentor_only), db: Session = Depends(get_db)) -> MentorMeResponse:
    """Change the status to `PENDING`, so that coordinators can review the application.

    A rejected application can be submitted again after it is corrected.

    It never approves the applicant: the role stays `MENTOR_CANDIDATE`.
    """
    application = _lock_own_editable(user, db)
    if missing := missing_documents(application):
        raise HTTPException(
            status_code=422,
            detail={
                "detail": "Required documents are missing",
                "errors": [{"field": t.value, "message": "This document is required"} for t in missing],
            },
        )
    application.status = ApplicationStatus.PENDING
    application.submitted_at = utcnow()
    db.commit()
    return MentorMeResponse.from_application(application)


@router.post(
    "/me/documents",
    response_model=DocumentOut,
    status_code=status.HTTP_201_CREATED,
    summary="Upload an application document (PDF, JPG or PNG, up to 10 MB)",
    responses={
        409: {"description": "The application has already been submitted"},
        413: {"description": "File is larger than the allowed size"},
        415: {"description": "File is not a PDF, JPG or PNG"},
        422: {"description": "Empty file, unknown document type, or a spouse document from an unmarried applicant"},
        503: {"description": "The document storage is not available"},
    },
)
def upload_document(
    document_type: DocumentType = Form(...),
    file: UploadFile = File(...),
    user: User = Depends(mentor_only),
    db: Session = Depends(get_db),
    storage: Storage = Depends(get_storage),
) -> DocumentOut:
    """Add a document to the applicant's own draft or rejected application.

    `SPOUSE_*` types are accepted only if the applicant is `MARRIED`.
    Uploading never changes the application status: approval is a coordinator's decision.
    """
    checked = read_document(file, "file")

    application = _lock_own_editable(user, db)
    if (
        document_type.owner == DocumentOwner.SPOUSE
        and user.mentor_profile.marital_status != MaritalStatus.MARRIED
    ):
        raise field_error("document_type", "Spouse documents are accepted only from married applicants")

    document_id = uuid.uuid4()
    storage_key = store_document(checked, f"mentor-applications/{application.id}", document_id, storage)

    document = MentorDocument(
        id=document_id,
        application_id=application.id,
        document_type=document_type,
        original_filename=checked.original_filename,
        content_type=checked.content_type,
        size_bytes=len(checked.data),
        storage_key=storage_key,
        uploaded_by_id=user.id,
    )
    db.add(document)
    try:
        db.commit()
    except Exception:
        db.rollback()
        storage.delete(storage_key)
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
    disposition: Disposition = "attachment",
    user: User = Depends(mentor_only),
    db: Session = Depends(get_db),
    storage: Storage = Depends(get_storage),
) -> DocumentLink:
    """`disposition=inline` shows the file in the browser, `attachment` downloads it.

    The link expires after 5 minutes at most. Another applicant's document returns `404`.
    """
    application = _get_own_application(user, db)
    document = db.get(MentorDocument, document_id)
    if document is None or document.application_id != application.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")
    return create_link(document, storage, response, disposition)


@router.delete(
    "/me/documents/{document_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a document from my draft or rejected application",
    responses={
        404: {"description": "Document not found"},
        409: {"description": "The application has already been submitted"},
        503: {"description": "The document storage is not available"},
    },
)
def delete_my_document(
    document_id: uuid.UUID,
    user: User = Depends(mentor_only),
    db: Session = Depends(get_db),
    storage: Storage = Depends(get_storage),
) -> None:
    """Delete the file and its record. Another applicant's document returns `404`."""
    application = _lock_own_editable(user, db)
    document = db.get(MentorDocument, document_id)
    if document is None or document.application_id != application.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")
    delete_documents([document], db, storage)
    db.commit()
