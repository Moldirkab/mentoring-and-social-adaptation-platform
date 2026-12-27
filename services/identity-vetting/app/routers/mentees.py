"""Registration and accounts of children, managed by staff of their institution (FR-02, FR-13)."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Form, HTTPException, Response, status
from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import audit
from app.accounts import set_temporary_password
from app.db import get_db
from app.dependencies import require_roles
from app.document_links import Disposition, create_link
from app.models import AuditAction, MenteeConsent, Organisation, Role, User
from app.schemas import (
    AccountStatusUpdate,
    DocumentLink,
    MenteeCreate,
    MenteeOut,
    MenteeSummary,
    MenteeWithPassword,
    TemporaryPassword,
)
from app.storage import Storage, get_storage
from app.uploads import read_document, store_document

router = APIRouter(
    prefix="/api/v1/mentees",
    tags=["mentees"],
    responses={403: {"description": "Only orphanage and boarding school staff can use this endpoint"}},
)

staff_only = require_roles(Role.ORPHANAGE_STAFF)

_not_found = {404: {"description": "No such child in your institution"}}


def _get_mentee(mentee_id: uuid.UUID, staff: User, db: Session) -> User:
    """A child of the staff member's own institution. Any other ID returns 404 (FR-18)."""
    mentee = db.get(User, mentee_id)
    if (
        mentee is None
        or mentee.role != Role.MENTEE_MINOR
        or mentee.organisation_id != staff.organisation_id
    ):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Mentee not found")
    return mentee


def _check_not_registered(body: MenteeCreate, organisation: Organisation, db: Session) -> None:
    same_birth_date = db.scalars(
        select(User).where(
            User.role == Role.MENTEE_MINOR,
            User.organisation_id == organisation.id,
            User.birth_date == body.birth_date,
        )
    )
    # Compared in Python: whether the database ignores the case of Cyrillic depends on its settings.
    for other in same_birth_date:
        same_name = (
            other.first_name.casefold() == body.first_name.casefold()
            and other.last_name.casefold() == body.last_name.casefold()
        )
        different_patronymic = (
            other.patronymic and body.patronymic and other.patronymic.casefold() != body.patronymic.casefold()
        )
        if same_name and not different_patronymic:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="A child with this name and birth date is already registered in your institution",
            )

    login_taken = select(User.id).where(User.username == body.username)
    if body.email:
        login_taken = select(User.id).where(or_(User.username == body.username, User.email == body.email))
    if db.scalar(login_taken.limit(1)):
        raise _login_taken()


def _login_taken() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_409_CONFLICT, detail="This username or email is already registered"
    )


@router.post(
    "",
    response_model=MenteeWithPassword,
    status_code=status.HTTP_201_CREATED,
    summary="Register a child of my institution",
    responses={
        409: {"description": "The child, the username or the email is already registered"},
        413: {"description": "The consent scan is larger than the allowed size"},
        415: {"description": "The consent scan is not a PDF, JPG or PNG"},
        422: {"description": "Validation failed (one message per invalid field)"},
        503: {"description": "The document storage is not available"},
    },
)
def register_mentee(
    body: Annotated[MenteeCreate, Form(media_type="multipart/form-data")],
    response: Response,
    staff: User = Depends(staff_only),
    db: Session = Depends(get_db),
    storage: Storage = Depends(get_storage),
) -> MenteeWithPassword:
    """Create the account together with the consent of the child's legal representative.

    The server sets the role `MENTEE_MINOR` and the staff member's own institution. The consent
    needs a reference number, a scan (PDF, JPG or PNG) or both.

    The account is active at once. The response contains a temporary password, shown only here;
    the child must replace it at the first sign-in.
    """
    scan = read_document(body.consent_scan, "consent_scan") if body.consent_scan else None

    # Registrations in one institution run one after another, so the same child cannot be added twice.
    organisation = db.scalars(
        select(Organisation).where(Organisation.id == staff.organisation_id).with_for_update()
    ).one()
    _check_not_registered(body, organisation, db)

    mentee = User(
        id=uuid.uuid4(),
        username=body.username,
        email=body.email,
        role=Role.MENTEE_MINOR,
        organisation=organisation,
        first_name=body.first_name,
        last_name=body.last_name,
        patronymic=body.patronymic,
        birth_date=body.birth_date,
        phone=body.phone,
        city=organisation.city,
    )
    temporary = set_temporary_password(mentee)
    consent = MenteeConsent(
        id=uuid.uuid4(),
        given_by=body.consent_given_by,
        relationship_to_child=body.consent_relationship,
        given_on=body.consent_date,
        reference_number=body.consent_reference_number,
        recorded_by_id=staff.id,
    )
    mentee.mentee_consent = consent
    db.add(mentee)
    audit.record(db, staff, AuditAction.MENTEE_CREATED, mentee.id)
    try:
        db.flush()
    except IntegrityError:  # the same username or email was registered at the same moment
        db.rollback()
        raise _login_taken()

    if scan:
        # If the storage fails, nothing has been committed and the child is not registered.
        consent.storage_key = store_document(scan, f"mentee-consents/{mentee.id}", consent.id, storage)
        consent.original_filename = scan.original_filename
        consent.content_type = scan.content_type
        consent.size_bytes = len(scan.data)
    try:
        db.commit()
    except Exception:
        db.rollback()
        if scan:
            storage.delete(consent.storage_key)
        raise

    response.headers["Cache-Control"] = "no-store"
    return MenteeWithPassword(mentee=MenteeOut.model_validate(mentee), **temporary.model_dump())


@router.get("", response_model=list[MenteeSummary], summary="List the children of my institution")
def list_mentees(staff: User = Depends(staff_only), db: Session = Depends(get_db)) -> list[MenteeSummary]:
    """Only names and account data. Opening a child's profile is recorded in the audit log."""
    mentees = db.scalars(
        select(User)
        .where(User.role == Role.MENTEE_MINOR, User.organisation_id == staff.organisation_id)
        .order_by(User.last_name, User.first_name, User.id)
    )
    return [MenteeSummary.model_validate(m) for m in mentees]


@router.get("/{mentee_id}", response_model=MenteeOut, summary="Get a child's profile", responses=_not_found)
def get_mentee(
    mentee_id: uuid.UUID, response: Response, staff: User = Depends(staff_only), db: Session = Depends(get_db)
) -> MenteeOut:
    mentee = _get_mentee(mentee_id, staff, db)
    audit.record(db, staff, AuditAction.MENTEE_VIEWED, mentee.id)
    db.commit()
    response.headers["Cache-Control"] = "no-store"
    return MenteeOut.model_validate(mentee)


@router.get(
    "/{mentee_id}/consent/link",
    response_model=DocumentLink,
    summary="Get a temporary link to the consent scan",
    responses={
        404: {"description": "No such child in your institution, or the consent has no scan"},
        503: {"description": "The document storage is not available"},
    },
)
def get_consent_link(
    mentee_id: uuid.UUID,
    response: Response,
    disposition: Disposition = "attachment",
    staff: User = Depends(staff_only),
    db: Session = Depends(get_db),
    storage: Storage = Depends(get_storage),
) -> DocumentLink:
    """`disposition=inline` shows the file in the browser, `attachment` downloads it."""
    mentee = _get_mentee(mentee_id, staff, db)
    if mentee.mentee_consent is None or mentee.mentee_consent.storage_key is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="The consent has no scan")
    link = create_link(mentee.mentee_consent, storage, response, disposition)
    audit.record(db, staff, AuditAction.CONSENT_SCAN_OPENED, mentee.id)
    db.commit()
    return link


@router.patch(
    "/{mentee_id}",
    response_model=MenteeSummary,
    summary="Suspend or reactivate a child's account",
    responses=_not_found,
)
def update_mentee_status(
    mentee_id: uuid.UUID,
    body: AccountStatusUpdate,
    staff: User = Depends(staff_only),
    db: Session = Depends(get_db),
) -> MenteeSummary:
    """A suspended child cannot sign in, and access tokens issued earlier stop working at once."""
    mentee = _get_mentee(mentee_id, staff, db)
    mentee.is_active = body.is_active
    action = AuditAction.MENTEE_REACTIVATED if body.is_active else AuditAction.MENTEE_SUSPENDED
    audit.record(db, staff, action, mentee.id)
    db.commit()
    return MenteeSummary.model_validate(mentee)


@router.post(
    "/{mentee_id}/temporary-password",
    response_model=TemporaryPassword,
    summary="Give a child a new temporary password",
    responses=_not_found,
)
def reset_mentee_password(
    mentee_id: uuid.UUID, response: Response, staff: User = Depends(staff_only), db: Session = Depends(get_db)
) -> TemporaryPassword:
    """The old password stops working. The new one is shown only in this response."""
    mentee = _get_mentee(mentee_id, staff, db)
    temporary = set_temporary_password(mentee)
    audit.record(db, staff, AuditAction.MENTEE_PASSWORD_RESET, mentee.id)
    db.commit()
    response.headers["Cache-Control"] = "no-store"
    return temporary
