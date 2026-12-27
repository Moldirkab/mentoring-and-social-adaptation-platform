"""Account data, protected by role and organisation checks."""

import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app import audit
from app.db import get_db
from app.dependencies import get_current_user
from app.models import MENTOR_ROLES, ApplicationStatus, AuditAction, Role, User
from app.schemas import UserOut

router = APIRouter(prefix="/api/v1/users", tags=["users"])

_forbidden = HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not have access to this user")


@router.get(
    "/{user_id}",
    response_model=UserOut,
    summary="Get a user's account data",
    responses={403: {"description": "No access to this user"}, 404: {"description": "User not found"}},
)
def get_user(user_id: uuid.UUID, current: User = Depends(get_current_user), db: Session = Depends(get_db)) -> UserOut:
    """Allowed for: the user themself, the system administrator, and coordinators.

    Coordinators can read any mentor applicant or mentor (mentors do not belong to an
    organisation), and other users only within their own organisation (FR-18). An applicant
    whose application is still a draft is not visible to coordinators.

    Mentor applicants and mentors cannot read mentee accounts here. Mentors will see a mentee
    only within an active pair, which is handled by the Matching & Pairs service.
    """
    if current.id == user_id:
        return UserOut.model_validate(current)

    # Check the role before looking the user up, so others cannot probe which IDs exist.
    if current.role not in (Role.NGO_COORDINATOR, Role.SYSTEM_ADMIN):
        raise _forbidden

    target = db.get(User, user_id)
    if target is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    if (
        current.role == Role.NGO_COORDINATOR
        and target.role not in MENTOR_ROLES
        and target.organisation_id != current.organisation_id
    ):
        raise _forbidden
    if (
        current.role == Role.NGO_COORDINATOR
        and target.mentor_application is not None
        and target.mentor_application.status == ApplicationStatus.DRAFT
    ):
        raise _forbidden
    if target.role == Role.MENTEE_MINOR:
        audit.record(db, current, AuditAction.MENTEE_VIEWED, target.id)
        db.commit()
    return UserOut.model_validate(target)
