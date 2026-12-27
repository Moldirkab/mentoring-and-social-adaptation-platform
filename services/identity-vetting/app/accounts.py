"""Setting passwords: temporary ones for accounts that someone else creates, and the user's own."""

from datetime import timedelta

from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import EmailLink, Invitation, User, utcnow
from app.schemas import TemporaryPassword
from app.security import generate_temporary_password, hash_password


def set_temporary_password(user: User) -> TemporaryPassword:
    """Replace the password. The plain value is returned once and never stored."""
    password = generate_temporary_password()
    expires_at = utcnow() + timedelta(hours=get_settings().temporary_password_hours)
    user.password_hash = hash_password(password)
    user.must_change_password = True
    user.temporary_password_expires_at = expires_at
    return TemporaryPassword(temporary_password=password, expires_at=expires_at)


def set_own_password(user: User, password: str, db: Session) -> None:
    """Save a password chosen by the user. All earlier links from emails stop working."""
    user.password_hash = hash_password(password)
    user.must_change_password = False
    user.temporary_password_expires_at = None
    db.execute(delete(Invitation).where(Invitation.user_id == user.id))
    db.execute(delete(EmailLink).where(EmailLink.user_id == user.id))
