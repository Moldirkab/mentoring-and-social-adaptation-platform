"""Coordinator-only endpoints."""

import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import Select, func, or_, select
from sqlalchemy.orm import Session, contains_eager

from app.db import get_db
from app.dependencies import require_roles
from app.document_links import Disposition, create_link
from app.errors import field_error
from app.models import (
    ApplicationStatus,
    GraduateApplication,
    GraduateDocument,
    MentorApplication,
    MentorDocument,
    MentorProfile,
    Role,
    User,
    utcnow,
)
from app.schemas import (
    ApplicationSummary,
    DocumentLink,
    DocumentOut,
    GraduateApplicationOut,
    GraduateApplicationSummary,
    GraduateDecision,
    MentorDecision,
    MentorMeResponse,
    missing_documents,
)
from app.storage import Storage, get_storage

router = APIRouter(prefix="/api/v1/coordinator", tags=["coordinator"])

coordinator_only = require_roles(Role.NGO_COORDINATOR)


@router.get(
    "/mentor-applications",
    response_model=list[ApplicationSummary],
    summary="List submitted mentor applications",
    responses={403: {"description": "Only coordinators can list applications"}},
)
def list_mentor_applications(
    status_filter: ApplicationStatus | None = Query(default=None, alias="status"),
    coordinator: User = Depends(coordinator_only),
    db: Session = Depends(get_db),
) -> list[ApplicationSummary]:
    """Mentors do not belong to an organisation, so every coordinator sees every submitted application.

    Drafts are never returned: they are incomplete and visible only to the applicant.
    """
    document_count = (
        select(func.count(MentorDocument.id))
        .where(MentorDocument.application_id == MentorApplication.id)
        .correlate(MentorApplication)
        .scalar_subquery()
    )
    query = (
        select(MentorApplication, User, MentorProfile, document_count)
        .join(User, User.id == MentorApplication.mentor_id)
        .join(MentorProfile, MentorProfile.user_id == User.id)
        .where(MentorApplication.status != ApplicationStatus.DRAFT)
        .order_by(MentorApplication.submitted_at, MentorApplication.id)
    )
    if status_filter is not None:
        query = query.where(MentorApplication.status == status_filter)

    return [
        ApplicationSummary(
            application_id=application.id,
            mentor_id=user.id,
            first_name=user.first_name,
            last_name=user.last_name,
            city=user.city,
            meeting_format=profile.meeting_format,
            status=application.status,
            document_count=count,
            created_at=application.created_at,
            submitted_at=application.submitted_at,
        )
        for application, user, profile, count in db.execute(query).all()
    ]


def _get_submitted_application(application_id: uuid.UUID, db: Session, lock: bool = False) -> MentorApplication:
    """A draft returns the same 404 as an unknown ID, so coordinators cannot tell that it exists."""
    application = db.get(MentorApplication, application_id, with_for_update=lock)
    if application is None or application.status == ApplicationStatus.DRAFT:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Mentor application not found")
    return application


@router.get(
    "/mentor-applications/{application_id}",
    response_model=MentorMeResponse,
    summary="Get a mentor's application and its documents",
    responses={404: {"description": "Application not found"}},
)
def get_mentor_application(
    application_id: uuid.UUID, coordinator: User = Depends(coordinator_only), db: Session = Depends(get_db)
) -> MentorMeResponse:
    return MentorMeResponse.from_application(_get_submitted_application(application_id, db))


@router.post(
    "/mentor-applications/{application_id}/decision",
    response_model=MentorMeResponse,
    summary="Approve or reject a mentor's application",
    responses={
        404: {"description": "Application not found"},
        409: {"description": "The application is not waiting for a decision"},
        422: {"description": "The comment is missing, or a required document is missing for an approval"},
    },
)
def decide_mentor_application(
    application_id: uuid.UUID,
    body: MentorDecision,
    coordinator: User = Depends(coordinator_only),
    db: Session = Depends(get_db),
) -> MentorMeResponse:
    """`APPROVED` changes the role to `MENTOR`. The mentor does not join any organisation.

    After `REJECTED` the applicant sees the comment, can correct the application and submit it again.
    """
    # The lock lets only one of two coordinators decide.
    application = _get_submitted_application(application_id, db, lock=True)
    if application.status != ApplicationStatus.PENDING:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="The application is not waiting for a decision"
        )
    # Possible only for applications submitted before drafts existed.
    if body.decision == "APPROVED" and missing_documents(application):
        raise field_error("decision", "Required documents are missing")
    application.status = ApplicationStatus(body.decision)
    application.review_comment = body.comment
    application.reviewed_by_id = coordinator.id
    application.reviewed_at = utcnow()
    if application.status == ApplicationStatus.APPROVED:
        application.mentor.role = Role.MENTOR
    db.commit()
    return MentorMeResponse.from_application(application)


@router.get(
    "/mentor-applications/{application_id}/documents",
    response_model=list[DocumentOut],
    summary="List the documents of a mentor application",
    responses={404: {"description": "Application not found"}},
)
def list_application_documents(
    application_id: uuid.UUID,
    coordinator: User = Depends(coordinator_only),
    db: Session = Depends(get_db),
) -> list[DocumentOut]:
    application = _get_submitted_application(application_id, db)
    return [DocumentOut.model_validate(d) for d in application.documents]


@router.get(
    "/mentor-applications/{application_id}/documents/{document_id}/link",
    response_model=DocumentLink,
    summary="Get a temporary link to a mentor's document",
    responses={
        404: {"description": "Document not found in this application"},
        503: {"description": "The document storage is not available"},
    },
)
def get_application_document_link(
    application_id: uuid.UUID,
    document_id: uuid.UUID,
    response: Response,
    disposition: Disposition = "attachment",
    coordinator: User = Depends(coordinator_only),
    db: Session = Depends(get_db),
    storage: Storage = Depends(get_storage),
) -> DocumentLink:
    """`disposition=inline` shows the file in the browser, `attachment` downloads it.

    The link expires after 5 minutes at most.
    """
    _get_submitted_application(application_id, db)
    document = db.get(MentorDocument, document_id)
    if document is None or document.application_id != application_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")
    return create_link(document, storage, response, disposition)


# --- Graduates ----------------------------------------------------------------------------


def _visible_graduate_applications(coordinator: User) -> Select:
    """Submitted applications of graduates without an organisation, and of the coordinator's own graduates.

    An approved graduate belongs to one NGO, so coordinators of other NGOs no longer see them (FR-18).
    """
    return (
        select(GraduateApplication)
        .join(GraduateApplication.graduate)
        .where(
            GraduateApplication.status != ApplicationStatus.DRAFT,
            or_(User.organisation_id.is_(None), User.organisation_id == coordinator.organisation_id),
        )
    )


def _get_graduate_application(
    application_id: uuid.UUID, coordinator: User, db: Session, lock: bool = False
) -> GraduateApplication:
    query = _visible_graduate_applications(coordinator).where(GraduateApplication.id == application_id)
    if lock:
        query = query.with_for_update(of=GraduateApplication)
    application = db.scalar(query)
    if application is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Graduate application not found")
    return application


_no_graduate = {404: {"description": "Application not found, or the graduate belongs to another NGO"}}


@router.get(
    "/graduate-applications",
    response_model=list[GraduateApplicationSummary],
    summary="List submitted applications of graduates",
)
def list_graduate_applications(
    status_filter: ApplicationStatus | None = Query(default=None, alias="status"),
    coordinator: User = Depends(coordinator_only),
    db: Session = Depends(get_db),
) -> list[GraduateApplicationSummary]:
    """Every coordinator sees `PENDING` and `REJECTED` applications, and `APPROVED` ones of their own NGO."""
    query = (
        _visible_graduate_applications(coordinator)
        .options(contains_eager(GraduateApplication.graduate))
        .order_by(GraduateApplication.submitted_at, GraduateApplication.id)
    )
    if status_filter is not None:
        query = query.where(GraduateApplication.status == status_filter)
    return [GraduateApplicationSummary.from_application(a) for a in db.scalars(query)]


@router.get(
    "/graduate-applications/{application_id}",
    response_model=GraduateApplicationOut,
    summary="Get a graduate's application and its documents",
    responses=_no_graduate,
)
def get_graduate_application(
    application_id: uuid.UUID, coordinator: User = Depends(coordinator_only), db: Session = Depends(get_db)
) -> GraduateApplicationOut:
    return GraduateApplicationOut.from_application(_get_graduate_application(application_id, coordinator, db))


@router.get(
    "/graduate-applications/{application_id}/documents/{document_id}/link",
    response_model=DocumentLink,
    summary="Get a temporary link to a graduate's document",
    responses={
        404: {"description": "Document not found in this application"},
        503: {"description": "The document storage is not available"},
    },
)
def get_graduate_document_link(
    application_id: uuid.UUID,
    document_id: uuid.UUID,
    response: Response,
    disposition: Disposition = "attachment",
    coordinator: User = Depends(coordinator_only),
    db: Session = Depends(get_db),
    storage: Storage = Depends(get_storage),
) -> DocumentLink:
    """`disposition=inline` shows the file in the browser, `attachment` downloads it."""
    application = _get_graduate_application(application_id, coordinator, db)
    document = db.get(GraduateDocument, document_id)
    if document is None or document.application_id != application.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")
    return create_link(document, storage, response, disposition)


@router.post(
    "/graduate-applications/{application_id}/decision",
    response_model=GraduateApplicationOut,
    summary="Approve or reject a graduate's application",
    responses={
        **_no_graduate,
        409: {"description": "The application is not waiting for a decision"},
        422: {"description": "A rejection needs a comment"},
    },
)
def decide_graduate_application(
    application_id: uuid.UUID,
    body: GraduateDecision,
    coordinator: User = Depends(coordinator_only),
    db: Session = Depends(get_db),
) -> GraduateApplicationOut:
    """`APPROVED` gives the graduate the role `MENTEE_GRADUATE` and adds them to the coordinator's NGO.

    `REJECTED` needs a comment. The graduate sees it, can correct the application and submit it again.
    """
    # The lock lets only one of two coordinators decide.
    application = _get_graduate_application(application_id, coordinator, db, lock=True)
    if application.status != ApplicationStatus.PENDING:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="The application is not waiting for a decision"
        )
    application.status = ApplicationStatus(body.decision)
    application.review_comment = body.comment
    application.reviewed_by_id = coordinator.id
    application.reviewed_at = utcnow()
    if application.status == ApplicationStatus.APPROVED:
        application.graduate.role = Role.MENTEE_GRADUATE
        application.graduate.organisation_id = coordinator.organisation_id
    db.commit()
    return GraduateApplicationOut.from_application(application)
