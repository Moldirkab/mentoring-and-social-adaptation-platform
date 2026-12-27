"""Temporary passwords for accounts that someone else creates."""

from datetime import timedelta

from app.config import get_settings
from app.models import User, utcnow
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
