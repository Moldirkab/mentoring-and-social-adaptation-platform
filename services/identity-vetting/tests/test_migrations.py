import pytest
from alembic import command
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app.db import engine
from tests.conftest import alembic_config

USER_ID = "00000000-0000-0000-0000-000000000001"


def test_models_match_migrations():
    command.check(alembic_config())


def test_existing_mentor_survives_migration_0002():
    """A mentor registered before 0002 is kept, with an unknown (not guessed) marital status."""
    config = alembic_config()
    command.downgrade(config, "0001")
    try:
        with engine.begin() as conn:
            conn.execute(
                text(
                    "INSERT INTO users (id, email, password_hash, role, first_name, last_name, is_active, created_at) "
                    "VALUES (:id, 'old@example.org', 'x', 'MENTOR_CANDIDATE', 'Old', 'Mentor', true, now())"
                ),
                {"id": USER_ID},
            )
            conn.execute(
                text(
                    "INSERT INTO mentor_profiles (user_id, is_citizen_kz, is_permanent_resident, motivation, "
                    "interests, meeting_format, availability) VALUES (:id, true, true, 'm', '[]', 'BOTH', 'a')"
                ),
                {"id": USER_ID},
            )
    finally:
        command.upgrade(config, "head")

    with engine.connect() as conn:
        rows = conn.execute(text("SELECT marital_status FROM mentor_profiles")).all()
    assert rows == [(None,)]


def test_existing_users_keep_their_passwords_after_migration_0003():
    config = alembic_config()
    command.downgrade(config, "0002")
    try:
        with engine.begin() as conn:
            conn.execute(
                text(
                    "INSERT INTO users (id, email, password_hash, role, first_name, last_name, is_active, created_at) "
                    "VALUES (:id, 'old@example.org', 'x', 'SYSTEM_ADMIN', 'Old', 'Admin', true, now())"
                ),
                {"id": USER_ID},
            )
    finally:
        command.upgrade(config, "head")

    with engine.connect() as conn:
        row = conn.execute(
            text("SELECT password_hash, must_change_password, temporary_password_expires_at FROM users")
        ).one()
    assert row == ("x", False, None)


def test_existing_organisations_become_ngos_after_migration_0004():
    config = alembic_config()
    command.downgrade(config, "0003")
    try:
        with engine.begin() as conn:
            conn.execute(
                text("INSERT INTO organisations (id, name, city, created_at) VALUES (:id, 'Old', 'Almaty', now())"),
                {"id": USER_ID},
            )
    finally:
        command.upgrade(config, "head")

    with engine.connect() as conn:
        assert conn.execute(text("SELECT name, type FROM organisations")).one() == ("Old", "NGO")


def test_existing_applications_keep_their_status_after_migration_0005():
    config = alembic_config()
    command.downgrade(config, "0004")
    try:
        with engine.begin() as conn:
            conn.execute(
                text(
                    "INSERT INTO users (id, email, password_hash, role, first_name, last_name, is_active, created_at) "
                    "VALUES (:id, 'old@example.org', 'x', 'MENTOR_CANDIDATE', 'Old', 'Mentor', true, now())"
                ),
                {"id": USER_ID},
            )
            conn.execute(
                text(
                    "INSERT INTO mentor_applications (id, mentor_id, status, created_at, updated_at) "
                    "VALUES (:id, :id, 'PENDING', now(), now())"
                ),
                {"id": USER_ID},
            )
    finally:
        command.upgrade(config, "head")

    with engine.connect() as conn:
        row = conn.execute(text("SELECT status, submitted_at, consent_given_at FROM mentor_applications")).one()
    assert row == ("PENDING", None, None)


def test_existing_users_keep_their_emails_after_migration_0006():
    config = alembic_config()
    command.downgrade(config, "0005")
    try:
        with engine.begin() as conn:
            conn.execute(
                text(
                    "INSERT INTO users (id, email, password_hash, role, first_name, last_name, is_active, created_at) "
                    "VALUES (:id, 'old@example.org', 'x', 'ORPHANAGE_STAFF', 'Old', 'Staff', true, now())"
                ),
                {"id": USER_ID},
            )
    finally:
        command.upgrade(config, "head")

    with engine.connect() as conn:
        assert conn.execute(text("SELECT email, username FROM users")).one() == ("old@example.org", None)


def test_account_without_email_and_username_is_not_possible():
    with pytest.raises(IntegrityError), engine.begin() as conn:
        conn.execute(
            text(
                "INSERT INTO users (id, password_hash, role, first_name, last_name, is_active, created_at) "
                "VALUES (:id, 'x', 'MENTEE_MINOR', 'No', 'Login', true, now())"
            ),
            {"id": USER_ID},
        )


def test_existing_accounts_count_as_verified_after_migration_0010():
    config = alembic_config()
    command.downgrade(config, "0009")
    try:
        with engine.begin() as conn:
            conn.execute(
                text(
                    "INSERT INTO users (id, email, password_hash, role, first_name, last_name, is_active, created_at) "
                    "VALUES (:id, 'old@example.org', 'x', 'MENTOR_CANDIDATE', 'Old', 'Mentor', true, now())"
                ),
                {"id": USER_ID},
            )
    finally:
        command.upgrade(config, "head")

    with engine.connect() as conn:
        assert conn.execute(text("SELECT email_verified FROM users")).all() == [(True,)]
