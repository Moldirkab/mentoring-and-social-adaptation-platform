"""Coordinator-only endpoints."""

import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.dependencies import require_roles
from app.document_links import create_link
from app.models import ApplicationStatus, MentorApplication, MentorDocument, MentorProfile, Role, User
from app.schemas import ApplicationSummary, DocumentLink, DocumentOut
from app.storage import Storage, get_storage

router = APIRouter(prefix="/api/v1/coordinator", tags=["coordinator"])

coordinator_only = require_roles(Role.NGO_COORDINATOR)


@router.get(
    "/mentor-applications",
    response_model=list[ApplicationSummary],
    summary="List all mentor applications",
    responses={403: {"description": "Only coordinators can list applications"}},
)
def list_mentor_applications(
    status_filter: ApplicationStatus | None = Query(default=None, alias="status"),
    coordinator: User = Depends(coordinator_only),
    db: Session = Depends(get_db),
) -> list[ApplicationSummary]:
    """Mentors do not belong to an organisation, so every coordinator sees every application."""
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
        .order_by(MentorApplication.created_at)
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
        )
        for application, user, profile, count in db.execute(query).all()
    ]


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
    application = db.get(MentorApplication, application_id)
    if application is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Mentor application not found")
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
    coordinator: User = Depends(coordinator_only),
    db: Session = Depends(get_db),
    storage: Storage = Depends(get_storage),
) -> DocumentLink:
    """The link expires after 5 minutes at most."""
    document = db.get(MentorDocument, document_id)
    if document is None or document.application_id != application_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")
    return create_link(document, storage, response)
