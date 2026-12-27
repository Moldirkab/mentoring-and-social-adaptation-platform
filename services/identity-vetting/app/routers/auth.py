from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db
from app.dependencies import get_signed_in_user
from app.errors import field_error
from app.invitations import find_invitation
from app.models import Role, User, utcnow
from app.schemas import (
    ADMIN_PASSWORD_MIN_LENGTH,
    ChangePasswordRequest,
    InvitationAccept,
    InvitationOut,
    InvitationToken,
    LoginRequest,
    TokenResponse,
)
from app.security import create_access_token, hash_password, verify_password

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])


@router.post(
    "/login",
    response_model=TokenResponse,
    summary="Sign in with email (or a child's username) and password",
    responses={
        401: {"description": "Invalid email or password (generic message)"},
        403: {"description": "The temporary password has expired"},
    },
)
def login(body: LoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    # A username never contains "@", so the two cannot be confused.
    login = body.email.lower()
    user = db.scalar(select(User).where((User.email if "@" in login else User.username) == login))
    password_ok = verify_password(body.password, user.password_hash if user else None)
    if user is None or not password_ok or not user.is_active:
        # Same message for every failure, so the response does not reveal whether the email exists.
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")

    # Reached only with the correct password, so this does not reveal anything to strangers.
    if user.must_change_password and (
        user.temporary_password_expires_at is None or user.temporary_password_expires_at <= utcnow()
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your temporary password has expired. Ask the person who created your account for a new one",
        )

    token = create_access_token(user.id, user.role.value, user.organisation_id)
    return TokenResponse(
        access_token=token,
        expires_in=get_settings().jwt_expire_minutes * 60,
        must_change_password=user.must_change_password,
    )


@router.post(
    "/change-password",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Change my password",
    responses={401: {"description": "Not signed in"}, 422: {"description": "Wrong current or weak new password"}},
)
def change_password(
    body: ChangePasswordRequest, user: User = Depends(get_signed_in_user), db: Session = Depends(get_db)
) -> None:
    """Works for every role, and is the only action allowed with a temporary password."""
    if not verify_password(body.current_password, user.password_hash):
        raise field_error("current_password", "The current password is wrong")
    if body.new_password == body.current_password:
        raise field_error("new_password", "The new password must be different from the current one")
    if user.role == Role.SYSTEM_ADMIN and len(body.new_password) < ADMIN_PASSWORD_MIN_LENGTH:
        raise field_error(
            "new_password", f"Administrator passwords need at least {ADMIN_PASSWORD_MIN_LENGTH} characters"
        )
    user.password_hash = hash_password(body.new_password)
    user.must_change_password = False
    user.temporary_password_expires_at = None
    db.commit()


_INVITATION_NOT_FOUND = "The link does not exist, has expired or has already been used"


@router.post(
    "/invitation",
    response_model=InvitationOut,
    summary="Show whose account an invitation is for",
    responses={404: {"description": _INVITATION_NOT_FOUND}},
)
def read_invitation(body: InvitationToken, db: Session = Depends(get_db)) -> InvitationOut:
    """Does not use up the link. It is a POST request, so that the token is not written to logs with the address."""
    invitation = find_invitation(body.token, db)
    if invitation is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_INVITATION_NOT_FOUND)
    user = invitation.user
    return InvitationOut(
        email=user.email,
        first_name=user.first_name,
        last_name=user.last_name,
        role=user.role,
        organisation_name=user.organisation.name,
        expires_at=invitation.expires_at,
    )


@router.post(
    "/invitation/accept",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Choose a password with an invitation",
    responses={404: {"description": _INVITATION_NOT_FOUND}, 422: {"description": "Weak password"}},
)
def accept_invitation(body: InvitationAccept, db: Session = Depends(get_db)) -> None:
    """The link stops working. The user then signs in with the email and the new password."""
    invitation = find_invitation(body.token, db, lock=True)
    if invitation is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_INVITATION_NOT_FOUND)
    user = invitation.user
    user.password_hash = hash_password(body.password)
    user.must_change_password = False
    user.temporary_password_expires_at = None
    db.delete(invitation)
    db.commit()
