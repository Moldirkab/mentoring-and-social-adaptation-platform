from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.accounts import set_own_password
from app.config import get_settings
from app.db import get_db
from app.dependencies import get_signed_in_user
from app.email_links import find_link, request_link, send_link
from app.errors import field_error
from app.invitations import find_invitation
from app.mail import Mailer, get_mailer
from app.models import LinkPurpose, Role, User, utcnow
from app.schemas import (
    ADMIN_PASSWORD_MIN_LENGTH,
    ChangePasswordRequest,
    EmailRequest,
    InvitationOut,
    LinkPassword,
    LinkToken,
    LoginRequest,
    TokenResponse,
)
from app.security import create_access_token, verify_password

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])


@router.post(
    "/login",
    response_model=TokenResponse,
    summary="Sign in with email (or a child's username) and password",
    responses={
        401: {"description": "Invalid email or password (generic message)"},
        403: {"description": "The temporary password has expired, or the email (`errors[0].field`) is not confirmed"},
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
    if not user.email_verified:
        message = "Confirm your email first: open the link that we sent to it"
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"detail": message, "errors": [{"field": "email", "message": message}]},
        )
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


def _check_admin_password(user: User, field: str, password: str) -> None:
    if user.role == Role.SYSTEM_ADMIN and len(password) < ADMIN_PASSWORD_MIN_LENGTH:
        raise field_error(field, f"Administrator passwords need at least {ADMIN_PASSWORD_MIN_LENGTH} characters")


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
    _check_admin_password(user, "new_password", body.new_password)
    set_own_password(user, body.new_password, db)
    db.commit()


_LINK_NOT_FOUND = "The link does not exist, has expired or has already been used"


@router.post(
    "/invitation",
    response_model=InvitationOut,
    summary="Show whose account an invitation is for",
    responses={404: {"description": _LINK_NOT_FOUND}},
)
def read_invitation(body: LinkToken, db: Session = Depends(get_db)) -> InvitationOut:
    """Does not use up the link. It is a POST request, so that the token is not written to logs with the address."""
    invitation = find_invitation(body.token, db)
    if invitation is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_LINK_NOT_FOUND)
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
    responses={404: {"description": _LINK_NOT_FOUND}, 422: {"description": "Weak password"}},
)
def accept_invitation(body: LinkPassword, db: Session = Depends(get_db)) -> None:
    """The link stops working. The user then signs in with the email and the new password."""
    invitation = find_invitation(body.token, db, lock=True)
    if invitation is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_LINK_NOT_FOUND)
    set_own_password(invitation.user, body.password, db)
    db.commit()


# --- Links that users request themselves (FR-14) ------------------------------------------


def _email_link(
    body: EmailRequest, purpose: LinkPurpose, background: BackgroundTasks, db: Session, mailer: Mailer
) -> None:
    token = request_link(body.email, purpose, db)
    if token:
        # Sent after the response, so its time does not reveal whether the account exists.
        background.add_task(send_link, body.email, purpose, token, mailer)


@router.post(
    "/verify-email/request",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Send the link for confirming my email again",
)
def request_verification(
    body: EmailRequest,
    background: BackgroundTasks,
    db: Session = Depends(get_db),
    mailer: Mailer = Depends(get_mailer),
) -> None:
    """The answer is always the same. At most one email a minute is sent, only to an address waiting for confirmation."""
    _email_link(body, LinkPurpose.VERIFY_EMAIL, background, db, mailer)


@router.post(
    "/verify-email",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Confirm my email with the link",
    responses={404: {"description": _LINK_NOT_FOUND}},
)
def verify_email(body: LinkToken, db: Session = Depends(get_db)) -> None:
    """The link stops working. The user can now sign in."""
    link = find_link(body.token, LinkPurpose.VERIFY_EMAIL, db)
    if link is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_LINK_NOT_FOUND)
    link.user.email_verified = True
    db.delete(link)
    db.commit()


@router.post(
    "/password-reset/request",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Send a link for choosing a new password",
)
def request_password_reset(
    body: EmailRequest,
    background: BackgroundTasks,
    db: Session = Depends(get_db),
    mailer: Mailer = Depends(get_mailer),
) -> None:
    """The answer is always the same, so it does not reveal whether the account exists. At most one email a minute.

    Not for children: staff of their institution give them a new temporary password.
    """
    _email_link(body, LinkPurpose.RESET_PASSWORD, background, db, mailer)


@router.post(
    "/password-reset",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Choose a new password with the link",
    responses={404: {"description": _LINK_NOT_FOUND}, 422: {"description": "Weak password"}},
)
def reset_password(body: LinkPassword, db: Session = Depends(get_db)) -> None:
    """The link stops working, and the old password too. The link came by email, so the email is confirmed as well."""
    link = find_link(body.token, LinkPurpose.RESET_PASSWORD, db)
    if link is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_LINK_NOT_FOUND)
    user = link.user
    _check_admin_password(user, "password", body.password)
    user.email_verified = True
    set_own_password(user, body.password, db)
    db.commit()
