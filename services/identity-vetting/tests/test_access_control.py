import uuid
from datetime import datetime, timedelta, timezone

import jwt
import pytest

from app.config import get_settings
from app.models import ApplicationStatus, Role
from tests.conftest import login, set_status

APPLICATIONS = "/api/v1/coordinator/mentor-applications"


# --- Coordinator-only functionality -------------------------------------------------


def test_applicant_cannot_list_mentor_applications(client, applicant):
    response = client.get(APPLICATIONS, headers=applicant["headers"])
    assert response.status_code == 403


@pytest.mark.parametrize("role", [Role.MENTEE_GRADUATE, Role.MENTOR, Role.SYSTEM_ADMIN])
def test_other_roles_cannot_list_mentor_applications(client, org, make_user, role):
    make_user(role, org, "user@example.org")
    response = client.get(APPLICATIONS, headers=login(client, "user@example.org"))
    assert response.status_code == 403


def test_unauthenticated_request_is_rejected(client):
    assert client.get(APPLICATIONS).status_code == 401


def test_every_coordinator_sees_all_mentor_applications(client, org, other_org, make_user, registration_payload):
    for email in ("first@example.org", "second@example.org"):
        user_id = client.post("/api/v1/mentors/register", json=registration_payload(email=email)).json()["user_id"]
        set_status(user_id, ApplicationStatus.PENDING)
    make_user(Role.NGO_COORDINATOR, org, "coordinator.almaty@example.org")
    make_user(Role.NGO_COORDINATOR, other_org, "coordinator.astana@example.org")

    for coordinator in ("coordinator.almaty@example.org", "coordinator.astana@example.org"):
        response = client.get(APPLICATIONS, headers=login(client, coordinator))
        assert response.status_code == 200
        applications = response.json()
        assert len(applications) == 2
        assert {a["status"] for a in applications} == {"PENDING"}
        assert {a["document_count"] for a in applications} == {0}


def test_coordinator_can_filter_by_status(client, org, make_user, applicant):
    set_status(applicant["id"], ApplicationStatus.PENDING)
    make_user(Role.NGO_COORDINATOR, org, "coordinator@example.org")
    headers = login(client, "coordinator@example.org")

    assert len(client.get(APPLICATIONS, params={"status": "PENDING"}, headers=headers).json()) == 1
    assert client.get(APPLICATIONS, params={"status": "APPROVED"}, headers=headers).json() == []


# --- Mentee data ------------------------------------------------------------------


def test_applicant_cannot_read_mentee_data(client, org, make_user, applicant):
    mentee = make_user(Role.MENTEE_GRADUATE, org, "mentee@example.org")
    response = client.get(f"/api/v1/users/{mentee.id}", headers=applicant["headers"])
    assert response.status_code == 403
    assert "mentee@example.org" not in response.text


def test_applicant_cannot_probe_which_user_ids_exist(client, applicant):
    response = client.get(f"/api/v1/users/{uuid.uuid4()}", headers=applicant["headers"])
    assert response.status_code == 403


def test_applicant_can_read_own_account(client, applicant):
    response = client.get(f"/api/v1/users/{applicant['id']}", headers=applicant["headers"])
    assert response.status_code == 200
    assert response.json()["role"] == "MENTOR_CANDIDATE"


def test_coordinator_reads_mentee_of_own_organisation_only(client, org, other_org, make_user):
    own_mentee = make_user(Role.MENTEE_GRADUATE, org, "own-mentee@example.org")
    foreign_mentee = make_user(Role.MENTEE_GRADUATE, other_org, "foreign-mentee@example.org")
    make_user(Role.NGO_COORDINATOR, org, "coordinator@example.org")
    headers = login(client, "coordinator@example.org")

    assert client.get(f"/api/v1/users/{own_mentee.id}", headers=headers).status_code == 200
    assert client.get(f"/api/v1/users/{foreign_mentee.id}", headers=headers).status_code == 403


def test_any_coordinator_can_read_a_mentor_applicant(client, org, other_org, make_user, applicant):
    set_status(applicant["id"], ApplicationStatus.PENDING)
    make_user(Role.NGO_COORDINATOR, org, "coordinator.almaty@example.org")
    make_user(Role.NGO_COORDINATOR, other_org, "coordinator.astana@example.org")

    for coordinator in ("coordinator.almaty@example.org", "coordinator.astana@example.org"):
        response = client.get(f"/api/v1/users/{applicant['id']}", headers=login(client, coordinator))
        assert response.status_code == 200
        assert response.json()["organisation_id"] is None


def test_applicant_endpoints_reject_other_roles(client, org, make_user):
    make_user(Role.MENTEE_GRADUATE, org, "mentee@example.org")
    response = client.get("/api/v1/mentors/me", headers=login(client, "mentee@example.org"))
    assert response.status_code == 403


# --- Tokens -------------------------------------------------------------------------


def test_invalid_token_is_rejected(client):
    response = client.get("/api/v1/mentors/me", headers={"Authorization": "Bearer not-a-token"})
    assert response.status_code == 401


def test_expired_token_is_rejected(client, applicant):
    settings = get_settings()
    past = datetime.now(timezone.utc) - timedelta(hours=1)
    token = jwt.encode(
        {"sub": applicant["id"], "role": "MENTOR_CANDIDATE", "iat": past, "exp": past + timedelta(minutes=15)},
        settings.jwt_secret,
        algorithm=settings.jwt_algorithm,
    )
    response = client.get("/api/v1/mentors/me", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 401


def test_token_signed_with_another_key_is_rejected(client, applicant):
    token = jwt.encode(
        {"sub": applicant["id"], "role": "NGO_COORDINATOR", "exp": datetime.now(timezone.utc) + timedelta(minutes=5)},
        "attacker-chosen-secret-key-that-is-long-enough",
        algorithm="HS256",
    )
    response = client.get(APPLICATIONS, headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 401


def test_role_comes_from_database_not_from_token(client, applicant):
    """Even a validly signed token claiming a coordinator role does not grant coordinator access."""
    settings = get_settings()
    token = jwt.encode(
        {"sub": applicant["id"], "role": "NGO_COORDINATOR", "exp": datetime.now(timezone.utc) + timedelta(minutes=5)},
        settings.jwt_secret,
        algorithm=settings.jwt_algorithm,
    )
    response = client.get(APPLICATIONS, headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 403
