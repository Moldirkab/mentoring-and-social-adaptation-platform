"""Accounts of orphanage and boarding school staff. Shared password rules are tested in test_admin.py."""

import uuid

import pytest
from sqlalchemy import select

from app import seed
from app.models import OrganisationType, Role, User
from tests.conftest import _create_org, login
from tests.test_admin import (  # noqa: F401  (admin is a fixture)
    APPLICATIONS,
    COORDINATORS,
    NEW_PASSWORD,
    ORGANISATIONS,
    STAFF,
    admin,
    payload,
)

EMAIL = "staff@example.org"


def create(client, headers, org, url=STAFF, **overrides):
    return client.post(url, headers=headers, json=payload(org, email=EMAIL, **overrides))


@pytest.mark.parametrize("org_type", [OrganisationType.ORPHANAGE, OrganisationType.BOARDING_SCHOOL])
def test_staff_account_from_creation_to_own_password(client, admin, db, mailer, org_type):  # noqa: F811
    institution = _create_org("Test Institution", "Almaty", org_type)
    response = create(client, admin, institution)
    assert response.status_code == 201, response.text
    assert response.json()["staff"]["organisation"]["type"] == org_type.value

    user = db.scalar(select(User).where(User.email == EMAIL))
    assert (user.role, user.organisation_id) == (Role.ORPHANAGE_STAFF, institution.id)

    body = {"token": mailer.token(), "password": NEW_PASSWORD}
    assert client.post("/api/v1/auth/invitation/accept", json=body).status_code == 204
    headers = login(client, EMAIL, NEW_PASSWORD)
    own_account = f"/api/v1/users/{user.id}"
    assert client.get(own_account, headers=headers).json()["role"] == "ORPHANAGE_STAFF"


def test_each_role_needs_the_right_organisation_type(client, admin, org, orphanage, db):  # noqa: F811
    for url, wrong in ((STAFF, org), (COORDINATORS, orphanage)):
        response = create(client, admin, wrong, url)
        assert response.status_code == 422
        assert response.json()["errors"][0]["field"] == "organisation_id"
    assert db.scalar(select(User).where(User.email == EMAIL)) is None


@pytest.mark.parametrize("overrides", [{"role": "SYSTEM_ADMIN"}, {"first_name": " "}, {"organisation_id": str(uuid.uuid4())}])
def test_invalid_staff_is_rejected(client, admin, orphanage, overrides):  # noqa: F811
    assert create(client, admin, orphanage, **overrides).status_code == 422


def test_email_must_be_unique_across_roles(client, admin, orphanage, org, make_user):  # noqa: F811
    make_user(Role.NGO_COORDINATOR, org, EMAIL)
    assert create(client, admin, orphanage).status_code == 409


def test_staff_and_coordinators_are_managed_separately(client, admin, orphanage, org, make_user):  # noqa: F811
    staff = make_user(Role.ORPHANAGE_STAFF, orphanage, EMAIL)
    coordinator = make_user(Role.NGO_COORDINATOR, org, "coordinator@example.org")

    assert [u["email"] for u in client.get(STAFF, headers=admin).json()] == [EMAIL]
    assert [u["email"] for u in client.get(COORDINATORS, headers=admin).json()] == ["coordinator@example.org"]
    assert client.get(STAFF, headers=admin, params={"organisation_id": str(org.id)}).json() == []

    for url in (f"{STAFF}/{coordinator.id}", f"{COORDINATORS}/{staff.id}"):
        assert client.patch(url, headers=admin, json={"is_active": False}).status_code == 404
        assert client.post(f"{url}/invitation", headers=admin).status_code == 404


def test_suspended_staff_is_signed_out(client, admin, orphanage, make_user):  # noqa: F811
    staff = make_user(Role.ORPHANAGE_STAFF, orphanage, EMAIL)
    headers = login(client, EMAIL)
    client.patch(f"{STAFF}/{staff.id}", headers=admin, json={"is_active": False})
    assert client.get(f"/api/v1/users/{staff.id}", headers=headers).status_code == 401
    client.patch(f"{STAFF}/{staff.id}", headers=admin, json={"is_active": True})
    login(client, EMAIL)


def test_staff_cannot_see_mentor_applications(client, orphanage, make_user):
    make_user(Role.ORPHANAGE_STAFF, orphanage, EMAIL)
    assert client.get(APPLICATIONS, headers=login(client, EMAIL)).status_code == 403


def test_organisations_can_be_filtered_by_type(client, admin, org, orphanage):  # noqa: F811
    listed = client.get(ORGANISATIONS, headers=admin, params={"type": "ORPHANAGE"}).json()
    assert [(o["name"], o["type"]) for o in listed] == [(orphanage.name, "ORPHANAGE")]


def test_demo_data_can_be_loaded_twice(client):
    seed.run()
    seed.run()
    login(client, "orphanage.staff@example.org", seed.DEMO_PASSWORD)
