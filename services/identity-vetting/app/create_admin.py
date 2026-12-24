"""Create the first system administrator.

    python -m app.create_admin

Run it in a terminal on the server. There is deliberately no API endpoint for this.
The command refuses to run if an administrator already exists and never changes an existing account.
"""

import getpass
import sys

from pydantic import ValidationError
from sqlalchemy import func, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.db import SessionLocal
from app.models import Role, User
from app.schemas import AdminCreate
from app.security import hash_password

# Any fixed number works; every run of this command must use the same one.
_LOCK_ID = 19_000_001


class AdminCreationError(Exception):
    """The administrator was not created. The message is safe to show."""


def ensure_no_admin(db: Session) -> None:
    # Deactivated administrators count too.
    if db.scalar(select(User.id).where(User.role == Role.SYSTEM_ADMIN).limit(1)) is not None:
        raise AdminCreationError("A system administrator already exists. Nothing was changed.")


def create_first_admin(db: Session, data: AdminCreate) -> User:
    # Two runs at the same time wait for each other here, so only the first one succeeds.
    # PostgreSQL releases the lock when the transaction ends.
    db.execute(select(func.pg_advisory_xact_lock(_LOCK_ID)))
    ensure_no_admin(db)
    if db.scalar(select(User.id).where(User.email == data.email)) is not None:
        raise AdminCreationError("This email already belongs to another account. Nothing was changed.")

    admin = User(
        email=data.email,
        password_hash=hash_password(data.password),
        role=Role.SYSTEM_ADMIN,
        first_name=data.first_name,
        last_name=data.last_name,
    )
    db.add(admin)
    db.commit()
    return admin


def _ask() -> AdminCreate:
    email = input("Email: ")
    first_name = input("First name: ")
    last_name = input("Last name: ")
    password = getpass.getpass("Password (at least 12 characters, with a letter and a digit): ")
    if getpass.getpass("Repeat the password: ") != password:
        raise AdminCreationError("The passwords do not match. Nothing was changed.")
    try:
        return AdminCreate(email=email, first_name=first_name, last_name=last_name, password=password)
    except ValidationError as exc:
        # Only the field and the message: the full error would print the password.
        problems = [f"  {e['loc'][0]}: {e['msg'].removeprefix('Value error, ')}" for e in exc.errors()]
        raise AdminCreationError("\n".join(["Nothing was changed. Please correct:", *problems])) from None


def main() -> int:
    if not sys.stdin.isatty():
        print("Run this command in an interactive terminal, so the password stays hidden.", file=sys.stderr)
        return 1
    try:
        with SessionLocal() as db:
            ensure_no_admin(db)  # stop before asking any questions
        data = _ask()
        with SessionLocal() as db:
            admin = create_first_admin(db, data)
    except AdminCreationError as exc:
        print(exc, file=sys.stderr)
        return 1
    except SQLAlchemyError:
        # The original error could include the values being saved.
        print("Database error. Check that the database is running and migrated.", file=sys.stderr)
        return 1
    except (KeyboardInterrupt, EOFError):
        print("\nCancelled. Nothing was changed.", file=sys.stderr)
        return 1
    print(f"System administrator created: {admin.email}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
