"""Shared test setup.

Tests run against a real PostgreSQL database (TEST_DATABASE_URL), by default the
`identity_vetting_test` database of the docker-compose `db` service. All data is fake.
"""

import os
import re
from datetime import date
from pathlib import Path

TEST_DATABASE_URL = os.environ.get(
    "TEST_DATABASE_URL",
    "postgresql+psycopg://identity:identity@localhost:5433/identity_vetting_test",
)
# Must be set before the app is imported, because the engine is created on import.
os.environ["DATABASE_URL"] = TEST_DATABASE_URL
os.environ["STORAGE_BACKEND"] = "local"  # MinIO is tested separately in test_minio_storage.py
os.environ["CORS_ORIGINS"] = "http://localhost:3000"
os.environ["WEB_URL"] = "http://localhost:3000"
os.environ["SMTP_HOST"] = ""  # tests never send real emails, even with a local .env file
os.environ.setdefault("JWT_SECRET", "test-secret-not-for-production-use-only")

import pytest  # noqa: E402
from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import select, text  # noqa: E402

from app.db import Base, SessionLocal, engine  # noqa: E402
from app.mail import MailError, get_mailer  # noqa: E402
from app.main import app  # noqa: E402
from app.models import ApplicationStatus, MentorApplication, Organisation, OrganisationType, Role, User  # noqa: E402
from app.security import hash_password  # noqa: E402
from app.storage import LocalStorage, get_storage  # noqa: E402

TEST_PASSWORD = "TestPass123"  # fake password for all test accounts

# Mentor applications that the applicant cannot change. A rejected one can be corrected.
LOCKED = [ApplicationStatus.PENDING, ApplicationStatus.APPROVED, ApplicationStatus.SUSPENDED]

PDF_BYTES = b"%PDF-1.4\n% fake test document\n%%EOF\n"
JPG_BYTES = b"\xff\xd8\xff\xe0" + b"\x00" * 64
PNG_BYTES = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64


def alembic_config() -> Config:
    root = Path(__file__).resolve().parent.parent
    config = Config(str(root / "alembic.ini"))
    config.set_main_option("script_location", str(root / "migrations"))
    return config


def _drop_schema() -> None:
    Base.metadata.drop_all(engine)
    with engine.begin() as conn:
        conn.execute(text("DROP TABLE IF EXISTS alembic_version"))


@pytest.fixture(scope="session", autouse=True)
def _schema():
    """Build the schema with the real migrations, so the tests cover them too."""
    _drop_schema()
    command.upgrade(alembic_config(), "head")
    yield
    _drop_schema()


@pytest.fixture(autouse=True)
def _clean_tables():
    yield
    with engine.begin() as conn:
        for table in reversed(Base.metadata.sorted_tables):
            conn.execute(table.delete())


@pytest.fixture
def storage(tmp_path) -> LocalStorage:
    return LocalStorage(tmp_path / "storage")


class FakeMailer:
    """Keeps emails in memory. With `broken` it behaves like a mail server that is down."""

    def __init__(self) -> None:
        self.sent: list[tuple[str, str]] = []  # address, text
        self.broken = False

    def send(self, to: str, subject: str, text: str) -> None:
        if self.broken:
            raise MailError("test")
        self.sent.append((to, text))

    def token(self) -> str:
        """The token of the link in the last email."""
        return re.search(r"http://localhost:3000/[a-z-]+#(\S+)", self.sent[-1][1]).group(1)


@pytest.fixture
def mailer() -> FakeMailer:
    return FakeMailer()


@pytest.fixture
def client(storage, mailer):
    app.dependency_overrides[get_storage] = lambda: storage
    app.dependency_overrides[get_mailer] = lambda: mailer
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture
def db():
    with SessionLocal() as session:
        yield session


def _create_org(name: str, city: str, org_type: OrganisationType = OrganisationType.NGO) -> Organisation:
    with SessionLocal() as session:
        org = Organisation(name=name, type=org_type, city=city)
        session.add(org)
        session.commit()
        return org


@pytest.fixture
def org() -> Organisation:
    return _create_org("Test NGO Almaty", "Almaty")


@pytest.fixture
def other_org() -> Organisation:
    return _create_org("Test NGO Astana", "Astana")


@pytest.fixture
def orphanage() -> Organisation:
    return _create_org("Test Orphanage Almaty", "Almaty", OrganisationType.ORPHANAGE)


@pytest.fixture
def make_user():
    """Insert a user directly, for roles that cannot self-register."""

    def _make(role: Role, organisation: Organisation | None, email: str) -> User:
        with SessionLocal() as session:
            user = User(
                email=email,
                password_hash=hash_password(TEST_PASSWORD),
                role=role,
                organisation_id=organisation.id if organisation else None,
                first_name="Test",
                last_name=role.value.title(),
                birth_date=date(2007, 5, 1) if role == Role.MENTEE_GRADUATE else None,
                city=organisation.city if organisation else None,
            )
            session.add(user)
            session.commit()
            return user

    return _make


def years_ago(years: int, days: int = 0) -> date:
    """The date `years` years before today, shifted by `days` (positive = later)."""
    from datetime import timedelta

    today = date.today()
    try:
        anniversary = today.replace(year=today.year - years)
    except ValueError:  # 29 February
        anniversary = today.replace(year=today.year - years, day=28)
    return anniversary + timedelta(days=days)


@pytest.fixture
def registration_payload():
    def _payload(**overrides) -> dict:
        payload = {
            "email": "aliya.mentor@example.org",
            "password": TEST_PASSWORD,
            "first_name": "Aliya",
            "last_name": "Testova",
            "patronymic": None,
            "birth_date": years_ago(30).isoformat(),
            "phone": "+77011234567",
            "city": "Almaty",
            "is_citizen_kz": True,
            "is_permanent_resident": True,
            "marital_status": "NOT_MARRIED",
            "motivation": "I want to help young people prepare for independent life.",
            "experience": "Volunteered at a youth centre for two years.",
            "interests": ["programming", "football"],
            "meeting_format": "BOTH",
            "availability": "Weekday evenings and Saturday mornings",
            "personal_data_consent": True,
        }
        payload.update(overrides)
        return payload

    return _payload


def login(client: TestClient, email: str, password: str = TEST_PASSWORD) -> dict[str, str]:
    response = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


@pytest.fixture
def applicant(client, registration_payload):
    """A registered mentor applicant and their auth headers."""
    return _register(client, registration_payload())


@pytest.fixture
def married_applicant(client, registration_payload):
    return _register(client, registration_payload(email="married.mentor@example.org", marital_status="MARRIED"))


def set_status(applicant_id: str, status: ApplicationStatus) -> None:
    """Set the status directly, for tests that are not about submitting."""
    with SessionLocal() as session:
        application = session.scalar(select(MentorApplication).where(MentorApplication.mentor_id == applicant_id))
        application.status = status
        session.commit()


def confirm_email(email: str) -> None:
    """Confirm an address directly, for tests that are not about the link in the email."""
    with SessionLocal() as session:
        session.scalar(select(User).where(User.email == email)).email_verified = True
        session.commit()


def _register(client: TestClient, payload: dict) -> dict:
    response = client.post("/api/v1/mentors/register", json=payload)
    assert response.status_code == 201, response.text
    confirm_email(payload["email"])
    return {"id": response.json()["user_id"], "headers": login(client, payload["email"])}
