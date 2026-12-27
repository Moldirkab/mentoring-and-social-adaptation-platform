import threading

import pytest
from sqlalchemy import func, select

from app import create_admin, seed
from app.db import SessionLocal
from app.models import Role, User
from app.schemas import AdminCreate
from app.security import verify_password
from tests.conftest import login

ADMIN_PASSWORD = "FakeAdminPass2026"  # fake test password
EMAIL = "first.admin@example.org"


@pytest.fixture
def run(monkeypatch):
    """Run the command with typed answers, as in a terminal."""

    def _run(email=EMAIL, first="Asel", last="Testova", password=ADMIN_PASSWORD, repeat=None, tty=True) -> int:
        answers = iter([email, first, last])
        passwords = iter([password, password if repeat is None else repeat])
        monkeypatch.setattr("builtins.input", lambda prompt="": next(answers))
        monkeypatch.setattr(create_admin.getpass, "getpass", lambda prompt="": next(passwords))
        monkeypatch.setattr(create_admin.sys.stdin, "isatty", lambda: tty, raising=False)
        return create_admin.main()

    return _run


def count_users(db) -> int:
    return db.scalar(select(func.count(User.id)))


def test_creates_the_administrator_who_can_sign_in(run, client, db, capsys):
    assert run(email=" First.Admin@Example.org ") == 0

    admin = db.scalar(select(User))
    assert (admin.email, admin.role, admin.organisation_id) == (EMAIL, Role.SYSTEM_ADMIN, None)
    assert admin.is_active
    assert admin.password_hash.startswith("$argon2id$")
    assert ADMIN_PASSWORD not in admin.password_hash
    assert verify_password(ADMIN_PASSWORD, admin.password_hash)

    output = capsys.readouterr()
    assert EMAIL in output.out
    assert ADMIN_PASSWORD not in output.out + output.err
    login(client, EMAIL, ADMIN_PASSWORD)


def test_password_with_outer_spaces_works_at_sign_in(run, client):
    typed = f" {ADMIN_PASSWORD} "
    assert run(password=typed) == 0
    login(client, EMAIL, typed)


@pytest.mark.parametrize("active", [True, False])
def test_second_run_changes_nothing(run, db, capsys, active):
    assert run() == 0
    admin = db.scalar(select(User))
    admin.is_active = active
    db.commit()
    before = (admin.id, admin.email, admin.password_hash, admin.first_name, admin.is_active)

    assert run(email="second@example.org", first="Other", password="OtherFakePass2026") == 1
    assert "already exists" in capsys.readouterr().err
    db.expire_all()
    assert count_users(db) == 1
    admin = db.scalar(select(User))
    assert (admin.id, admin.email, admin.password_hash, admin.first_name, admin.is_active) == before


def test_two_runs_at_the_same_time_create_one_administrator(db):
    barrier = threading.Barrier(4)
    results = []

    def attempt(number: int) -> None:
        data = AdminCreate(
            email=f"admin{number}@example.org", first_name="A", last_name="B", password=ADMIN_PASSWORD
        )
        with SessionLocal() as session:
            barrier.wait()
            try:
                create_admin.create_first_admin(session, data)
                results.append("created")
            except create_admin.AdminCreationError:
                results.append("refused")

    threads = [threading.Thread(target=attempt, args=(n,)) for n in range(4)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert sorted(results) == ["created", "refused", "refused", "refused"]
    assert count_users(db) == 1


def test_existing_user_is_never_promoted(run, applicant, db, capsys):
    assert run(email="ALIYA.mentor@example.org") == 1
    assert "already belongs" in capsys.readouterr().err
    assert db.scalar(select(User)).role == Role.MENTOR_CANDIDATE


@pytest.mark.parametrize(
    "answers, message",
    [
        ({"password": "Short1"}, "at least 12"),
        ({"password": "onlylettershere"}, "one letter and one digit"),
        ({"repeat": "DifferentPass2026"}, "do not match"),
        ({"email": "not-an-email"}, "email"),
        ({"first": "  "}, "first_name"),
    ],
)
def test_invalid_input_creates_nothing_and_hides_the_password(run, db, capsys, answers, message):
    assert run(**answers) == 1
    output = capsys.readouterr()
    assert message in output.err
    assert answers.get("password", ADMIN_PASSWORD) not in output.out + output.err
    assert count_users(db) == 0


def test_needs_an_interactive_terminal(run, db):
    assert run(tty=False) == 1
    assert count_users(db) == 0


def test_public_registration_cannot_create_an_administrator(client, registration_payload, db):
    response = client.post("/api/v1/mentors/register", json=registration_payload(role="SYSTEM_ADMIN"))
    assert response.status_code == 422
    assert count_users(db) == 0


def test_no_endpoint_creates_administrators(client):
    paths = client.get("/openapi.json").json()["paths"]
    creating = {path for path, methods in paths.items() if "post" in methods and "/admin" in path}
    assert creating == {
        "/api/v1/admin/organisations",
        "/api/v1/admin/coordinators",
        "/api/v1/admin/coordinators/{coordinator_id}/temporary-password",
        "/api/v1/admin/orphanage-staff",
        "/api/v1/admin/orphanage-staff/{staff_id}/temporary-password",
    }


def test_demo_data_has_no_administrator(db):
    seed.run()
    assert db.scalar(select(User).where(User.role == Role.SYSTEM_ADMIN)) is None
