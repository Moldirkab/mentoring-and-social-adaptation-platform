"""Coordinator-only endpoints."""

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.dependencies import require_roles
from app.models import ApplicationStatus, MentorApplication, MentorDocument, MentorProfile, Role, User
from app.schemas import ApplicationSummary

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
