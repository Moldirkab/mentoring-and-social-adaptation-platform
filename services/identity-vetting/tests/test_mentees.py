"""Registration of children by staff of their institution. All data is fake."""

import uuid
from datetime import date, timedelta

import pytest
from sqlalchemy import func, select

from app.main import app
from app.models import AuditRecord, MenteeConsent, OrganisationType, Role, User
from app.storage import StorageUnavailableError, get_storage
from tests.conftest import PDF_BYTES, TEST_PASSWORD, _create_org, login, years_ago

MENTEES = "/api/v1/mentees"
NEW_PASSWORD = "ChildPass2026"


@pytest.fixture
def staff(client, orphanage, make_user):
    make_user(Role.ORPHANAGE_STAFF, orphanage, "staff@example.org")
    return login(client, "staff@example.org")


@pytest.fixture
def other_staff(client, make_user):
    school = _create_org("Test Boarding School", "Astana", OrganisationType.BOARDING_SCHOOL)
    make_user(Role.ORPHANAGE_STAFF, school, "other.staff@example.org")
    return login(client, "other.staff@example.org")


def form(**overrides) -> dict:
    data = {
        "first_name": "Алия",
        "last_name": "Тестова",
        "birth_date": years_ago(15).isoformat(),
        "username": "aliya.t",
        "consent_given_by": "Fake Head Of Institution",
        "consent_relationship": "INSTITUTION_HEAD",
        "consent_date": date.today().isoformat(),
        "consent_reference_number": "TEST-12",
    }
    data.update(overrides)
    return {k: v for k, v in data.items() if v is not None}


def register(client, headers, scan: bytes | None = None, **overrides):
    files = {"consent_scan": ("consent.pdf", scan, "application/pdf")} if scan is not None else None
    return client.post(MENTEES, headers=headers, data=form(**overrides), files=files)


@pytest.fixture
def child(client, staff) -> dict:
    response = register(client, staff, scan=PDF_BYTES)
    assert response.status_code == 201, response.text
    return response.json()


def sign_in(client, username: str, password: str):
    return client.post("/api/v1/auth/login", json={"email": username, "password": password})


def actions(db) -> list[str]:
    return [a.value for a in db.scalars(select(AuditRecord.action).order_by(AuditRecord.created_at))]


def stored_files(storage) -> list:
    return [p for p in storage.root.rglob("*") if p.is_file()] if storage.root.exists() else []


# --- Registration -----------------------------------------------------------------


def test_child_from_registration_to_own_password(client, staff, orphanage, db):
    response = register(client, staff, phone="8 701 123 45 67", username="Aliya.T")
    assert response.status_code == 201, response.text
    assert response.headers["Cache-Control"] == "no-store"
    body = response.json()
    mentee = body["mentee"]
    assert (mentee["username"], mentee["email"], mentee["phone"]) == ("aliya.t", None, "+77011234567")
    assert mentee["organisation"]["id"] == str(orphanage.id)
    assert mentee["is_active"] is True
    assert mentee["consent"]["reference_number"] == "TEST-12"
    assert mentee["consent"]["has_scan"] is False

    user = db.get(User, uuid.UUID(mentee["id"]))
    assert user.role == Role.MENTEE_MINOR
    assert body["temporary_password"] not in user.password_hash

    signed_in = sign_in(client, "ALIYA.T", body["temporary_password"])
    assert signed_in.json()["must_change_password"] is True
    headers = {"Authorization": f"Bearer {signed_in.json()['access_token']}"}
    own_account = f"/api/v1/users/{mentee['id']}"
    assert client.get(own_account, headers=headers).status_code == 403
    changed = client.post(
        "/api/v1/auth/change-password",
        headers=headers,
        json={"current_password": body["temporary_password"], "new_password": NEW_PASSWORD},
    )
    assert changed.status_code == 204
    assert client.get(own_account, headers=login(client, "aliya.t", NEW_PASSWORD)).json()["username"] == "aliya.t"


def test_child_with_an_email_can_use_both_logins(client, staff):
    password = register(client, staff, email="Child@Example.org").json()["temporary_password"]
    for name in ("aliya.t", "child@example.org"):
        assert sign_in(client, name, password).status_code == 200


def test_unknown_username_gives_the_same_error_as_a_wrong_password(client, child):
    wrong, unknown = sign_in(client, "aliya.t", "WrongPass1"), sign_in(client, "nobody", "WrongPass1")
    assert (wrong.status_code, wrong.json()) == (unknown.status_code, unknown.json())
    assert wrong.status_code == 401


@pytest.mark.parametrize(
    "role",
    [r for r in Role if r != Role.ORPHANAGE_STAFF],
)
def test_other_roles_are_rejected(client, orphanage, make_user, child, role):
    make_user(role, orphanage, "user@example.org")
    headers = login(client, "user@example.org")
    url = f"{MENTEES}/{child['mentee']['id']}"
    responses = [
        register(client, headers, username="another"),
        client.get(MENTEES, headers=headers),
        client.get(url, headers=headers),
        client.get(f"{url}/consent/link", headers=headers),
        client.patch(url, headers=headers, json={"is_active": False}),
        client.post(f"{url}/temporary-password", headers=headers),
    ]
    assert [r.status_code for r in responses] == [403] * 6


def test_signing_in_is_required(client):
    url = f"{MENTEES}/{uuid.uuid4()}"
    assert register(client, None).status_code == 401
    assert client.get(MENTEES).status_code == 401
    assert client.get(url).status_code == 401
    assert client.get(f"{url}/consent/link").status_code == 401
    assert client.patch(url, json={"is_active": False}).status_code == 401
    assert client.post(f"{url}/temporary-password").status_code == 401


@pytest.mark.parametrize("birth_date, status", [
    (years_ago(10), 201),
    (years_ago(10, days=1), 422),
    (years_ago(18, days=1), 201),
    (years_ago(18), 422),
    (date.today() + timedelta(days=1), 422),
])  # fmt: skip
def test_age_limits(client, staff, birth_date, status):
    response = register(client, staff, birth_date=birth_date.isoformat())
    assert response.status_code == status
    if status == 422:
        assert [e["field"] for e in response.json()["errors"]] == ["birth_date"]


@pytest.mark.parametrize("field, value", [
    ("first_name", " "),
    ("last_name", None),
    ("username", "ab"),
    ("username", "070512500123"),  # looks like an IIN
    ("username", "алия"),
    ("username", "a@b.kz"),
    ("email", "not-an-email"),
    ("phone", "12345"),
    ("consent_given_by", None),
    ("consent_relationship", "FRIEND"),
    ("consent_date", (date.today() + timedelta(days=1)).isoformat()),
    ("role", "SYSTEM_ADMIN"),
    ("organisation_id", str(uuid.uuid4())),
])  # fmt: skip
def test_invalid_fields_are_rejected(client, staff, db, field, value):
    response = register(client, staff, **{field: value})
    assert response.status_code == 422, response.text
    assert [e["field"] for e in response.json()["errors"]] == [field]
    assert db.scalar(select(func.count(User.id)).where(User.role == Role.MENTEE_MINOR)) == 0


def test_empty_optional_fields_are_ignored(client, staff):
    response = register(client, staff, patronymic="", email="", phone=" ", consent_scan="")
    assert response.status_code == 201, response.text
    assert response.json()["mentee"]["patronymic"] is None


# --- Consent ----------------------------------------------------------------------


@pytest.mark.parametrize("reference", [None, "", "  "])
def test_consent_needs_a_scan_or_a_reference_number(client, staff, db, reference):
    response = register(client, staff, consent_reference_number=reference)
    assert response.status_code == 422
    assert [e["field"] for e in response.json()["errors"]] == ["consent_scan"]
    assert db.scalar(select(User).where(User.username == "aliya.t")) is None


def test_a_scan_is_enough(client, staff, db, storage):
    response = register(client, staff, scan=PDF_BYTES, consent_reference_number=None)
    assert response.status_code == 201, response.text
    assert response.json()["mentee"]["consent"]["has_scan"] is True
    assert "storage_key" not in response.text
    consent = db.scalar(select(MenteeConsent))
    assert storage.read(consent.storage_key) == PDF_BYTES
    assert consent.original_filename == "consent.pdf"


@pytest.mark.parametrize("scan, status", [(b"", 422), (b"plain text", 415), (b"%PDF-" + b"0" * 10 * 1024 * 1024, 413)])
def test_invalid_scan_registers_nobody(client, staff, db, storage, scan, status):
    assert register(client, staff, scan=scan).status_code == status
    assert db.scalar(select(User).where(User.username == "aliya.t")) is None
    assert stored_files(storage) == []


def test_storage_failure_registers_nobody(client, staff, db, storage):
    class Broken(type(storage)):
        def save(self, *args):
            raise StorageUnavailableError("down")

    app.dependency_overrides[get_storage] = lambda: Broken(storage.root)
    assert register(client, staff, scan=PDF_BYTES).status_code == 503
    assert db.scalar(select(User).where(User.username == "aliya.t")) is None
    assert actions(db) == []


# --- Duplicates -------------------------------------------------------------------


def test_same_child_cannot_be_registered_twice(client, staff, child, storage):
    response = register(client, staff, scan=PDF_BYTES, username="second", first_name="АЛИЯ", last_name="тестова")
    assert response.status_code == 409
    assert len(stored_files(storage)) == 1  # only the first child's scan


def test_similar_children_can_be_registered(client, staff, other_staff):
    assert register(client, staff, patronymic="Fakeovna").status_code == 201
    assert register(client, staff, patronymic="Testovna", username="second").status_code == 201
    assert register(client, staff, first_name="Дана", username="twin").status_code == 201
    assert register(client, other_staff, username="elsewhere").status_code == 201


def test_username_and_email_are_unique(client, staff, other_staff, child):
    assert register(client, other_staff).status_code == 409
    assert register(client, other_staff, username="free", email="staff@example.org").status_code == 409


# --- Managing accounts --------------------------------------------------------------


def test_staff_see_only_their_own_institution(client, staff, other_staff, child):
    listed = client.get(MENTEES, headers=staff).json()
    assert [m["username"] for m in listed] == ["aliya.t"]
    assert "birth_date" not in listed[0]
    assert client.get(MENTEES, headers=other_staff).json() == []

    url = f"{MENTEES}/{child['mentee']['id']}"
    assert client.get(url, headers=other_staff).status_code == 404
    assert client.get(f"{url}/consent/link", headers=other_staff).status_code == 404
    assert client.patch(url, headers=other_staff, json={"is_active": False}).status_code == 404
    assert client.post(f"{url}/temporary-password", headers=other_staff).status_code == 404


def test_other_accounts_cannot_be_managed_as_children(client, staff, orphanage, make_user):
    colleague = make_user(Role.ORPHANAGE_STAFF, orphanage, "colleague@example.org")
    url = f"{MENTEES}/{colleague.id}"
    assert client.get(url, headers=staff).status_code == 404
    assert client.patch(url, headers=staff, json={"is_active": False}).status_code == 404
    assert client.post(f"{url}/temporary-password", headers=staff).status_code == 404
    login(client, "colleague@example.org", TEST_PASSWORD)


def test_suspend_reactivate_and_new_password(client, staff, child):
    url = f"{MENTEES}/{child['mentee']['id']}"
    old = child["temporary_password"]
    assert client.patch(url, headers=staff, json={"is_active": False}).json()["is_active"] is False
    assert sign_in(client, "aliya.t", old).status_code == 401
    client.patch(url, headers=staff, json={"is_active": True})
    assert sign_in(client, "aliya.t", old).status_code == 200

    renewed = client.post(f"{url}/temporary-password", headers=staff)
    assert renewed.headers["Cache-Control"] == "no-store"
    assert sign_in(client, "aliya.t", old).status_code == 401
    assert sign_in(client, "aliya.t", renewed.json()["temporary_password"]).status_code == 200


def test_consent_link(client, staff, child, db):
    class WithLinks(type(app.dependency_overrides[get_storage]())):
        def signed_url(self, key, filename, content_type, expires_seconds, inline=False):
            return f"https://storage.example/{filename}?inline={inline}"

    root = app.dependency_overrides[get_storage]().root
    app.dependency_overrides[get_storage] = lambda: WithLinks(root)
    url = f"{MENTEES}/{child['mentee']['id']}/consent/link"
    response = client.get(url, headers=staff, params={"disposition": "inline"})
    assert response.json() == {"url": "https://storage.example/consent.pdf?inline=True", "expires_in": 300}
    assert actions(db) == ["MENTEE_CREATED", "CONSENT_SCAN_OPENED"]


def test_no_link_without_a_scan(client, staff):
    mentee_id = register(client, staff).json()["mentee"]["id"]
    assert client.get(f"{MENTEES}/{mentee_id}/consent/link", headers=staff).status_code == 404


# --- Audit log --------------------------------------------------------------------


def test_access_is_recorded(client, staff, other_staff, child, db):
    mentee_id = child["mentee"]["id"]
    url = f"{MENTEES}/{mentee_id}"
    assert client.get(url, headers=staff).json()["birth_date"] == years_ago(15).isoformat()
    client.get(url, headers=other_staff)  # 404: nothing was shown
    client.patch(url, headers=staff, json={"is_active": False})
    client.patch(url, headers=staff, json={"is_active": True})
    client.post(f"{url}/temporary-password", headers=staff)

    assert actions(db) == [
        "MENTEE_CREATED",
        "MENTEE_VIEWED",
        "MENTEE_SUSPENDED",
        "MENTEE_REACTIVATED",
        "MENTEE_PASSWORD_RESET",
    ]
    staff_id = db.scalar(select(User.id).where(User.email == "staff@example.org"))
    records = db.scalars(select(AuditRecord)).all()
    assert {(r.actor_id, str(r.mentee_id)) for r in records} == {(staff_id, mentee_id)}


def test_administrator_view_is_recorded(client, make_user, child, db):
    make_user(Role.SYSTEM_ADMIN, None, "admin@example.org")
    response = client.get(f"/api/v1/users/{child['mentee']['id']}", headers=login(client, "admin@example.org"))
    assert response.status_code == 200
    assert "birth_date" not in response.json()
    assert actions(db) == ["MENTEE_CREATED", "MENTEE_VIEWED"]


def test_audit_log_has_no_endpoints(client):
    assert not [path for path in client.get("/openapi.json").json()["paths"] if "audit" in path]
