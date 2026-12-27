import uuid
from datetime import timedelta

import pytest
from sqlalchemy import func, select

from app.models import Role, User, utcnow
from app.security import verify_password
from tests.conftest import TEST_PASSWORD, login

ORGANISATIONS = "/api/v1/admin/organisations"
COORDINATORS = "/api/v1/admin/coordinators"
STAFF = "/api/v1/admin/orphanage-staff"
CHANGE_PASSWORD = "/api/v1/auth/change-password"
APPLICATIONS = "/api/v1/coordinator/mentor-applications"
EMAIL = "new.coordinator@example.org"
NEW_PASSWORD = "MyOwnFakePass1"


@pytest.fixture
def admin(client, make_user) -> dict[str, str]:
    make_user(Role.SYSTEM_ADMIN, None, "admin@example.org")
    return login(client, "admin@example.org")


def payload(org, **overrides) -> dict:
    return {
        "email": EMAIL,
        "first_name": "Aigerim",
        "last_name": "Testova",
        "organisation_id": str(org.id),
        **overrides,
    }


@pytest.fixture
def created(client, admin, org) -> dict:
    response = client.post(COORDINATORS, headers=admin, json=payload(org))
    assert response.status_code == 201, response.text
    assert response.headers["Cache-Control"] == "no-store"
    return response.json()


def sign_in(client, password, email=EMAIL):
    return client.post("/api/v1/auth/login", json={"email": email, "password": password})


def change(client, headers, current, new):
    return client.post(CHANGE_PASSWORD, headers=headers, json={"current_password": current, "new_password": new})


# --- Access -----------------------------------------------------------------------------


def _requests():
    some_id = uuid.uuid4()
    return [
        ("POST", ORGANISATIONS),
        ("GET", ORGANISATIONS),
        ("POST", COORDINATORS),
        ("GET", COORDINATORS),
        ("PATCH", f"{COORDINATORS}/{some_id}"),
        ("POST", f"{COORDINATORS}/{some_id}/temporary-password"),
        ("POST", STAFF),
        ("GET", STAFF),
        ("PATCH", f"{STAFF}/{some_id}"),
        ("POST", f"{STAFF}/{some_id}/temporary-password"),
    ]


@pytest.mark.parametrize("role", [r for r in Role if r != Role.SYSTEM_ADMIN])
def test_other_roles_cannot_use_admin_endpoints(client, org, make_user, role):
    make_user(role, org, "user@example.org")
    headers = login(client, "user@example.org")
    for method, url in _requests():
        assert client.request(method, url, headers=headers, json={}).status_code == 403


def test_admin_endpoints_require_sign_in(client):
    for method, url in _requests():
        assert client.request(method, url, json={}).status_code == 401


# --- Organisations ----------------------------------------------------------------------


def test_create_and_list_organisations(client, admin):
    response = client.post(ORGANISATIONS, headers=admin, json={"name": "  Test NGO  ", "type": "NGO", "city": "Almaty"})
    assert response.status_code == 201
    assert response.json()["name"] == "Test NGO"
    assert client.get(ORGANISATIONS, headers=admin).json() == [response.json()]


def test_duplicate_organisation_is_rejected(client, admin, org):
    response = client.post(ORGANISATIONS, headers=admin, json={"name": org.name.upper(), "type": "NGO", "city": "Almaty"})
    assert response.status_code == 409


@pytest.mark.parametrize(
    "body",
    [
        {"name": " ", "type": "NGO", "city": "Almaty"},
        {"name": "A", "type": "NGO"},
        {"name": "A" * 201, "type": "NGO", "city": "B"},
        {"name": "A", "city": "Almaty"},
        {"name": "A", "type": "SCHOOL", "city": "Almaty"},
    ],
)
def test_invalid_organisation_is_rejected(client, admin, body):
    assert client.post(ORGANISATIONS, headers=admin, json=body).status_code == 422


# --- Creating coordinators ----------------------------------------------------------------


def test_created_coordinator_is_stored_safely(created, db, org):
    user = db.scalar(select(User).where(User.email == EMAIL))
    assert (user.role, user.organisation_id, user.is_active) == (Role.NGO_COORDINATOR, org.id, True)
    assert user.must_change_password
    assert user.password_hash.startswith("$argon2id$")
    assert verify_password(created["temporary_password"], user.password_hash)
    assert timedelta(hours=71) < user.temporary_password_expires_at - utcnow() <= timedelta(hours=72)


def test_list_shows_coordinators_without_passwords(client, admin, created, org, other_org, make_user):
    make_user(Role.NGO_COORDINATOR, other_org, "other@example.org")
    make_user(Role.MENTEE_GRADUATE, org, "mentee@example.org")

    listed = client.get(COORDINATORS, headers=admin)
    assert {c["email"] for c in listed.json()} == {EMAIL, "other@example.org"}
    assert "password_hash" not in listed.text and "temporary_password" not in listed.text

    filtered = client.get(COORDINATORS, headers=admin, params={"organisation_id": str(org.id)}).json()
    assert [c["email"] for c in filtered] == [EMAIL]
    assert filtered[0]["organisation"]["name"] == org.name


def test_duplicate_email_is_rejected(client, admin, created, org, db):
    response = client.post(COORDINATORS, headers=admin, json=payload(org, email=EMAIL.upper()))
    assert response.status_code == 409
    assert db.scalar(select(func.count(User.id)).where(User.role == Role.NGO_COORDINATOR)) == 1


@pytest.mark.parametrize(
    "overrides",
    [
        {"email": "not-an-email"},
        {"first_name": " "},
        {"last_name": ""},
        {"organisation_id": str(uuid.uuid4())},
        {"role": "SYSTEM_ADMIN"},
        {"password": "ChosenByAdmin1"},
    ],
)
def test_invalid_coordinator_is_rejected(client, admin, org, db, overrides):
    assert client.post(COORDINATORS, headers=admin, json=payload(org, **overrides)).status_code == 422
    assert db.scalar(select(User).where(User.role == Role.NGO_COORDINATOR)) is None


# --- Temporary password and first sign-in ---------------------------------------------------


def test_first_sign_in_requires_a_new_password(client, created):
    temporary = created["temporary_password"]
    signed_in = sign_in(client, temporary)
    assert signed_in.json()["must_change_password"] is True
    headers = {"Authorization": f"Bearer {signed_in.json()['access_token']}"}

    own_account = f"/api/v1/users/{created['coordinator']['id']}"
    for url in (APPLICATIONS, own_account):
        blocked = client.get(url, headers=headers)
        assert blocked.status_code == 403
        assert blocked.json()["detail"] == "Change your temporary password first"

    assert change(client, headers, temporary, NEW_PASSWORD).status_code == 204
    assert client.get(APPLICATIONS, headers=headers).status_code == 200
    assert sign_in(client, temporary).status_code == 401
    assert sign_in(client, NEW_PASSWORD).json()["must_change_password"] is False


def test_expired_temporary_password_is_refused_and_can_be_replaced(client, admin, created, db):
    user = db.scalar(select(User).where(User.email == EMAIL))
    user.temporary_password_expires_at = utcnow() - timedelta(seconds=1)
    db.commit()

    expired = sign_in(client, created["temporary_password"])
    assert expired.status_code == 403
    assert "expired" in expired.json()["detail"]
    # Without the correct password the answer stays generic.
    assert sign_in(client, "WrongPass123").status_code == 401

    url = f"{COORDINATORS}/{created['coordinator']['id']}/temporary-password"
    renewed = client.post(url, headers=admin)
    assert renewed.headers["Cache-Control"] == "no-store"
    assert sign_in(client, created["temporary_password"]).status_code == 401
    assert sign_in(client, renewed.json()["temporary_password"]).status_code == 200


def test_new_temporary_password_replaces_a_chosen_one(client, admin, org, make_user):
    coordinator = make_user(Role.NGO_COORDINATOR, org, EMAIL)
    headers = login(client, EMAIL)
    assert client.post(f"{COORDINATORS}/{coordinator.id}/temporary-password", headers=admin).status_code == 200
    assert client.get(APPLICATIONS, headers=headers).status_code == 403  # an open session is limited at once
    assert sign_in(client, TEST_PASSWORD).status_code == 401


# --- Changing a password ------------------------------------------------------------------


@pytest.mark.parametrize(
    "current, new, field",
    [
        ("WrongPass123", NEW_PASSWORD, "current_password"),
        (TEST_PASSWORD, TEST_PASSWORD, "new_password"),
        (TEST_PASSWORD, "short1", "new_password"),
        (TEST_PASSWORD, "onlyletters", "new_password"),
    ],
)
def test_invalid_password_change(client, applicant, current, new, field):
    response = change(client, applicant["headers"], current, new)
    assert response.status_code == 422
    assert response.json()["errors"][0]["field"] == field


def test_any_user_can_change_their_password(client, applicant):
    assert change(client, applicant["headers"], TEST_PASSWORD, NEW_PASSWORD).status_code == 204
    login(client, "aliya.mentor@example.org", NEW_PASSWORD)


def test_administrator_needs_a_longer_password(client, admin):
    assert change(client, admin, TEST_PASSWORD, "Eleven12345").status_code == 422
    assert change(client, admin, TEST_PASSWORD, "Twelve123456").status_code == 204


def test_password_change_requires_sign_in(client):
    assert change(client, {}, TEST_PASSWORD, NEW_PASSWORD).status_code == 401


# --- Suspending -----------------------------------------------------------------------------


def test_suspend_and_reactivate(client, admin, org, make_user):
    coordinator = make_user(Role.NGO_COORDINATOR, org, EMAIL)
    headers = login(client, EMAIL)
    url = f"{COORDINATORS}/{coordinator.id}"

    assert client.patch(url, headers=admin, json={"is_active": False}).json()["is_active"] is False
    assert client.get(APPLICATIONS, headers=headers).status_code == 401
    assert sign_in(client, TEST_PASSWORD).status_code == 401

    assert client.patch(url, headers=admin, json={"is_active": True}).status_code == 200
    assert sign_in(client, TEST_PASSWORD).status_code == 200


def test_other_accounts_cannot_be_changed(client, admin, applicant, db):
    admin_id = db.scalar(select(User.id).where(User.role == Role.SYSTEM_ADMIN))
    for user_id in (admin_id, applicant["id"], uuid.uuid4()):
        assert client.patch(f"{COORDINATORS}/{user_id}", headers=admin, json={"is_active": False}).status_code == 404
        assert client.post(f"{COORDINATORS}/{user_id}/temporary-password", headers=admin).status_code == 404


def test_status_update_accepts_only_the_status(client, admin, created):
    url = f"{COORDINATORS}/{created['coordinator']['id']}"
    assert client.patch(url, headers=admin, json={"is_active": True, "role": "SYSTEM_ADMIN"}).status_code == 422
