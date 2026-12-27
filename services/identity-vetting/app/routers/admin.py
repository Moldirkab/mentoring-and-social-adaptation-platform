"""Administrator-only endpoints: organisations, coordinator and orphanage staff accounts (FR-19)."""

import uuid
from collections.abc import Collection
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.config import get_settings
from app.db import get_db
from app.dependencies import require_roles
from app.errors import field_error
from app.models import CHILD_INSTITUTIONS, Organisation, OrganisationType, Role, User, utcnow
from app.schemas import (
    AccountStatusUpdate,
    CoordinatorCreate,
    CoordinatorOut,
    CoordinatorWithPassword,
    OrganisationCreate,
    OrganisationOut,
    OrphanageStaffCreate,
    OrphanageStaffOut,
    OrphanageStaffWithPassword,
    TemporaryPassword,
)
from app.security import generate_temporary_password, hash_password

router = APIRouter(
    prefix="/api/v1/admin",
    tags=["admin"],
    dependencies=[Depends(require_roles(Role.SYSTEM_ADMIN))],
    responses={403: {"description": "Only system administrators can use this endpoint"}},
)


def _set_temporary_password(user: User) -> TemporaryPassword:
    """Replace the password. The plain value is returned once and never stored."""
    password = generate_temporary_password()
    expires_at = utcnow() + timedelta(hours=get_settings().temporary_password_hours)
    user.password_hash = hash_password(password)
    user.must_change_password = True
    user.temporary_password_expires_at = expires_at
    return TemporaryPassword(temporary_password=password, expires_at=expires_at)


def _create_account(
    body: CoordinatorCreate, role: Role, organisation_types: Collection[OrganisationType], db: Session
) -> tuple[User, TemporaryPassword]:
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
        role=role,
        organisation=organisation,
        first_name=body.first_name,
        last_name=body.last_name,
        patronymic=body.patronymic,
        city=organisation.city,
    )
    temporary = _set_temporary_password(user)
    db.add(user)
    try:
        db.commit()
    except IntegrityError:  # the same email was registered at the same moment
        db.rollback()
        raise conflict
    return user, temporary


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
    response_model=CoordinatorWithPassword,
    status_code=status.HTTP_201_CREATED,
    summary="Create a coordinator with a temporary password",
    responses={409: {"description": "The email is already registered"}},
)
def create_coordinator(
    body: CoordinatorCreate, response: Response, db: Session = Depends(get_db)
) -> CoordinatorWithPassword:
    """The temporary password is shown only in this response. It must be changed after signing in."""
    user, temporary = _create_account(body, Role.NGO_COORDINATOR, {OrganisationType.NGO}, db)
    response.headers["Cache-Control"] = "no-store"
    return CoordinatorWithPassword(coordinator=CoordinatorOut.model_validate(user), **temporary.model_dump())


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
    "/coordinators/{coordinator_id}/temporary-password",
    response_model=TemporaryPassword,
    summary="Give a coordinator a new temporary password",
    responses={404: {"description": "Account not found"}},
)
def reset_coordinator_password(
    coordinator_id: uuid.UUID, response: Response, db: Session = Depends(get_db)
) -> TemporaryPassword:
    """The old password stops working. The new one is shown only in this response."""
    temporary = _set_temporary_password(_get_account(coordinator_id, Role.NGO_COORDINATOR, db))
    db.commit()
    response.headers["Cache-Control"] = "no-store"
    return temporary


# --- Orphanage and boarding school staff -----------------------------------------------


@router.post(
    "/orphanage-staff",
    response_model=OrphanageStaffWithPassword,
    status_code=status.HTTP_201_CREATED,
    summary="Create an orphanage staff member with a temporary password",
    responses={409: {"description": "The email is already registered"}},
)
def create_orphanage_staff(
    body: OrphanageStaffCreate, response: Response, db: Session = Depends(get_db)
) -> OrphanageStaffWithPassword:
    """The temporary password is shown only in this response. It must be changed after signing in."""
    user, temporary = _create_account(body, Role.ORPHANAGE_STAFF, CHILD_INSTITUTIONS, db)
    response.headers["Cache-Control"] = "no-store"
    return OrphanageStaffWithPassword(staff=OrphanageStaffOut.model_validate(user), **temporary.model_dump())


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
    "/orphanage-staff/{staff_id}/temporary-password",
    response_model=TemporaryPassword,
    summary="Give an orphanage staff member a new temporary password",
    responses={404: {"description": "Account not found"}},
)
def reset_orphanage_staff_password(
    staff_id: uuid.UUID, response: Response, db: Session = Depends(get_db)
) -> TemporaryPassword:
    """The old password stops working. The new one is shown only in this response."""
    temporary = _set_temporary_password(_get_account(staff_id, Role.ORPHANAGE_STAFF, db))
    db.commit()
    response.headers["Cache-Control"] = "no-store"
    return temporary
