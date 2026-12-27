"""Administrator-only endpoints: organisations, coordinator and orphanage staff accounts (FR-19)."""

import secrets
import uuid
from collections.abc import Collection

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.db import get_db
from app.dependencies import require_roles
from app.errors import field_error
from app.invitations import create_invitation, send_invitation
from app.mail import Mailer, get_mailer
from app.models import CHILD_INSTITUTIONS, Organisation, OrganisationType, Role, User
from app.schemas import (
    AccountStatusUpdate,
    CoordinatorCreate,
    CoordinatorInvited,
    CoordinatorOut,
    InvitationSent,
    OrganisationCreate,
    OrganisationOut,
    OrphanageStaffCreate,
    OrphanageStaffInvited,
    OrphanageStaffOut,
)
from app.security import hash_password

router = APIRouter(
    prefix="/api/v1/admin",
    tags=["admin"],
    dependencies=[Depends(require_roles(Role.SYSTEM_ADMIN))],
    responses={403: {"description": "Only system administrators can use this endpoint"}},
)


def _create_account(
    body: CoordinatorCreate, role: Role, organisation_types: Collection[OrganisationType], db: Session
) -> tuple[User, str]:
    """Add an account without a usable password. Returns it with the token of the invitation."""
    conflict = HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This email is already registered")
    organisation = db.get(Organisation, body.organisation_id)
    if organisation is None:
        raise field_error("organisation_id", "Organisation not found")
    if organisation.type not in organisation_types:
        allowed = " or ".join(sorted(t.value for t in organisation_types))
        raise field_error("organisation_id", f"The organisation must be of type {allowed}")
    if db.scalar(select(User.id).where(User.email == body.email)):
        raise conflict

    user = User(
        email=body.email,
        password_hash=hash_password(secrets.token_urlsafe(32)),  # nobody knows it
        must_change_password=True,
        role=role,
        organisation=organisation,
        first_name=body.first_name,
        last_name=body.last_name,
        patronymic=body.patronymic,
        city=organisation.city,
    )
    db.add(user)
    token = create_invitation(user, db)
    try:
        db.commit()
    except IntegrityError:  # the same email was registered at the same moment
        db.rollback()
        raise conflict
    return user, token


def _list_accounts(role: Role, organisation_id: uuid.UUID | None, db: Session) -> list[User]:
    query = (
        select(User)
        .where(User.role == role)
        .options(joinedload(User.organisation))
        .order_by(User.last_name, User.first_name, User.id)
    )
    if organisation_id is not None:
        query = query.where(User.organisation_id == organisation_id)
    return list(db.scalars(query))


def _get_account(user_id: uuid.UUID, role: Role, db: Session) -> User:
    user = db.get(User, user_id)
    # Accounts with another role, including administrators, cannot be changed through the endpoint.
    if user is None or user.role != role:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")
    return user


def _invite_again(user: User, db: Session, mailer: Mailer) -> InvitationSent:
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Reactivate the account first")
    token = create_invitation(user, db)
    db.commit()
    return send_invitation(user, token, mailer)


# --- Organisations ----------------------------------------------------------------------


@router.post(
    "/organisations",
    response_model=OrganisationOut,
    status_code=status.HTTP_201_CREATED,
    summary="Add an organisation",
    responses={409: {"description": "An organisation with this name already exists"}},
)
def create_organisation(body: OrganisationCreate, db: Session = Depends(get_db)) -> OrganisationOut:
    conflict = HTTPException(
        status_code=status.HTTP_409_CONFLICT, detail="An organisation with this name already exists"
    )
    if db.scalar(select(Organisation.id).where(func.lower(Organisation.name) == func.lower(body.name))):
        raise conflict
    organisation = Organisation(name=body.name, type=body.type, city=body.city)
    db.add(organisation)
    try:
        db.commit()
    except IntegrityError:  # the same name was added at the same moment
        db.rollback()
        raise conflict
    return OrganisationOut.model_validate(organisation)


@router.get("/organisations", response_model=list[OrganisationOut], summary="List organisations")
def list_organisations(
    organisation_type: OrganisationType | None = Query(default=None, alias="type"), db: Session = Depends(get_db)
) -> list[OrganisationOut]:
    query = select(Organisation).order_by(Organisation.name)
    if organisation_type is not None:
        query = query.where(Organisation.type == organisation_type)
    return [OrganisationOut.model_validate(o) for o in db.scalars(query)]


# --- Coordinators ----------------------------------------------------------------------


@router.post(
    "/coordinators",
    response_model=CoordinatorInvited,
    status_code=status.HTTP_201_CREATED,
    summary="Create a coordinator and send an invitation",
    responses={409: {"description": "The email is already registered"}},
)
def create_coordinator(
    body: CoordinatorCreate, db: Session = Depends(get_db), mailer: Mailer = Depends(get_mailer)
) -> CoordinatorInvited:
    """The user chooses a password through the link in the email. The account is created even if the email fails."""
    user, token = _create_account(body, Role.NGO_COORDINATOR, {OrganisationType.NGO}, db)
    invitation = send_invitation(user, token, mailer)
    return CoordinatorInvited(coordinator=CoordinatorOut.model_validate(user), **invitation.model_dump())


@router.get("/coordinators", response_model=list[CoordinatorOut], summary="List coordinators")
def list_coordinators(
    organisation_id: uuid.UUID | None = Query(default=None), db: Session = Depends(get_db)
) -> list[CoordinatorOut]:
    return [CoordinatorOut.model_validate(u) for u in _list_accounts(Role.NGO_COORDINATOR, organisation_id, db)]


@router.patch(
    "/coordinators/{coordinator_id}",
    response_model=CoordinatorOut,
    summary="Suspend or reactivate a coordinator",
    responses={404: {"description": "Account not found"}},
)
def update_coordinator_status(
    coordinator_id: uuid.UUID, body: AccountStatusUpdate, db: Session = Depends(get_db)
) -> CoordinatorOut:
    """A suspended user is signed out immediately and cannot sign in."""
    user = _get_account(coordinator_id, Role.NGO_COORDINATOR, db)
    user.is_active = body.is_active
    db.commit()
    return CoordinatorOut.model_validate(user)


@router.post(
    "/coordinators/{coordinator_id}/invitation",
    response_model=InvitationSent,
    summary="Send a coordinator a new invitation",
    responses={404: {"description": "Account not found"}, 409: {"description": "The account is suspended"}},
)
def invite_coordinator_again(
    coordinator_id: uuid.UUID, db: Session = Depends(get_db), mailer: Mailer = Depends(get_mailer)
) -> InvitationSent:
    """The earlier link stops working. An existing password works until the new link is used."""
    return _invite_again(_get_account(coordinator_id, Role.NGO_COORDINATOR, db), db, mailer)


# --- Orphanage and boarding school staff -----------------------------------------------


@router.post(
    "/orphanage-staff",
    response_model=OrphanageStaffInvited,
    status_code=status.HTTP_201_CREATED,
    summary="Create an orphanage staff member and send an invitation",
    responses={409: {"description": "The email is already registered"}},
)
def create_orphanage_staff(
    body: OrphanageStaffCreate, db: Session = Depends(get_db), mailer: Mailer = Depends(get_mailer)
) -> OrphanageStaffInvited:
    """The user chooses a password through the link in the email. The account is created even if the email fails."""
    user, token = _create_account(body, Role.ORPHANAGE_STAFF, CHILD_INSTITUTIONS, db)
    invitation = send_invitation(user, token, mailer)
    return OrphanageStaffInvited(staff=OrphanageStaffOut.model_validate(user), **invitation.model_dump())


@router.get("/orphanage-staff", response_model=list[OrphanageStaffOut], summary="List orphanage staff")
def list_orphanage_staff(
    organisation_id: uuid.UUID | None = Query(default=None), db: Session = Depends(get_db)
) -> list[OrphanageStaffOut]:
    return [OrphanageStaffOut.model_validate(u) for u in _list_accounts(Role.ORPHANAGE_STAFF, organisation_id, db)]


@router.patch(
    "/orphanage-staff/{staff_id}",
    response_model=OrphanageStaffOut,
    summary="Suspend or reactivate an orphanage staff member",
    responses={404: {"description": "Account not found"}},
)
def update_orphanage_staff_status(
    staff_id: uuid.UUID, body: AccountStatusUpdate, db: Session = Depends(get_db)
) -> OrphanageStaffOut:
    """A suspended user is signed out immediately and cannot sign in."""
    user = _get_account(staff_id, Role.ORPHANAGE_STAFF, db)
    user.is_active = body.is_active
    db.commit()
    return OrphanageStaffOut.model_validate(user)


@router.post(
    "/orphanage-staff/{staff_id}/invitation",
    response_model=InvitationSent,
    summary="Send an orphanage staff member a new invitation",
    responses={404: {"description": "Account not found"}, 409: {"description": "The account is suspended"}},
)
def invite_orphanage_staff_again(
    staff_id: uuid.UUID, db: Session = Depends(get_db), mailer: Mailer = Depends(get_mailer)
) -> InvitationSent:
    """The earlier link stops working. An existing password works until the new link is used."""
    return _invite_again(_get_account(staff_id, Role.ORPHANAGE_STAFF, db), db, mailer)
