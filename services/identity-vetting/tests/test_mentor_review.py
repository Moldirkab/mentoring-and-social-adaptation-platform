"""The coordinator's decision on mentor applications (FR-04). All data is fake."""

import uuid
from concurrent.futures import ThreadPoolExecutor

import pytest
from sqlalchemy import select

from app.models import ApplicationStatus, MentorApplication, Role, User
from tests.conftest import PDF_BYTES, login, set_status
from tests.test_documents import APPLICANT_TYPES, DOCUMENTS, get_me, upload

ME = "/api/v1/mentors/me"
REVIEW = "/api/v1/coordinator/mentor-applications"


@pytest.fixture
def submitted(client, applicant) -> dict:
    for document_type in APPLICANT_TYPES:
        assert upload(client, applicant["headers"], PDF_BYTES, document_type=document_type).status_code == 201
    response = client.post(f"{ME}/submit", headers=applicant["headers"])
    assert response.status_code == 200, response.text
    return applicant | {"application_id": response.json()["application_id"]}


@pytest.fixture
def coordinator(client, org, make_user):
    make_user(Role.NGO_COORDINATOR, org, "coordinator@example.org")
    return login(client, "coordinator@example.org")


@pytest.fixture
def other_coordinator(client, other_org, make_user):
    make_user(Role.NGO_COORDINATOR, other_org, "other@example.org")
    return login(client, "other@example.org")


def decide(client, headers, application_id, decision, comment="Checked the fake documents"):
    return client.post(
        f"{REVIEW}/{application_id}/decision", headers=headers, json={"decision": decision, "comment": comment}
    )


def test_coordinator_sees_the_whole_application(client, submitted, coordinator, registration_payload):
    response = client.get(f"{REVIEW}/{submitted['application_id']}", headers=coordinator)
    assert response.status_code == 200
    details = response.json()
    for field in ("motivation", "experience", "interests", "availability", "phone", "email", "marital_status"):
        assert details[field] == registration_payload()[field]
    assert len(details["documents"]) == len(APPLICANT_TYPES)
    assert details["review_comment"] is None


def test_drafts_and_unknown_applications_are_not_found(client, applicant, coordinator):
    draft = get_me(client, applicant["headers"])["application_id"]
    for application_id in (draft, uuid.uuid4()):
        assert client.get(f"{REVIEW}/{application_id}", headers=coordinator).status_code == 404
        assert decide(client, coordinator, application_id, "APPROVED").status_code == 404


def test_approval_activates_the_mentor(client, submitted, coordinator, other_coordinator, db):
    response = decide(client, coordinator, submitted["application_id"], "APPROVED")
    assert response.status_code == 200, response.text
    assert (response.json()["status"], response.json()["role"]) == ("APPROVED", "MENTOR")

    user = db.get(User, uuid.UUID(submitted["id"]))
    assert (user.role, user.organisation_id) == (Role.MENTOR, None)
    application = db.scalar(select(MentorApplication))
    assert db.get(User, application.reviewed_by_id).email == "coordinator@example.org"
    assert application.reviewed_at is not None

    # The mentor keeps the session and sees the decision, but can no longer change anything.
    me = get_me(client, submitted["headers"])
    assert (me["status"], me["review_comment"]) == ("APPROVED", "Checked the fake documents")
    assert client.post(f"{ME}/submit", headers=submitted["headers"]).status_code == 409
    # Mentors do not join an NGO, so every coordinator still sees them.
    assert client.get(f"{REVIEW}/{submitted['application_id']}", headers=other_coordinator).status_code == 200


def test_rejected_application_can_be_corrected_and_approved(
    client, submitted, coordinator, other_coordinator, registration_payload
):
    headers, application_id = submitted["headers"], submitted["application_id"]
    assert decide(client, coordinator, application_id, "REJECTED", " The scan is unreadable ").status_code == 200
    me = get_me(client, headers)
    assert (me["status"], me["role"]) == ("REJECTED", "MENTOR_CANDIDATE")
    assert me["review_comment"] == "The scan is unreadable"

    changes = registration_payload(city="Astana")
    for field in ("email", "password", "personal_data_consent"):
        changes.pop(field)
    assert client.put(ME, headers=headers, json=changes).json()["city"] == "Astana"
    old = me["documents"][0]
    assert client.delete(f"{DOCUMENTS}/{old['id']}", headers=headers).status_code == 204
    assert client.post(f"{ME}/submit", headers=headers).status_code == 422
    assert upload(client, headers, PDF_BYTES, document_type=old["document_type"]).status_code == 201

    again = client.post(f"{ME}/submit", headers=headers).json()
    assert again["status"] == "PENDING"
    assert again["submitted_at"] > me["submitted_at"]
    assert decide(client, other_coordinator, application_id, "APPROVED").json()["status"] == "APPROVED"


@pytest.mark.parametrize("status", [ApplicationStatus.APPROVED, ApplicationStatus.REJECTED, ApplicationStatus.SUSPENDED])
def test_only_pending_applications_can_be_decided(client, submitted, coordinator, status):
    set_status(submitted["id"], status)
    assert decide(client, coordinator, submitted["application_id"], "APPROVED").status_code == 409


def test_application_without_required_documents_can_only_be_rejected(client, applicant, coordinator):
    """Applications submitted before drafts existed can be incomplete."""
    set_status(applicant["id"], ApplicationStatus.PENDING)
    application_id = get_me(client, applicant["headers"])["application_id"]
    assert decide(client, coordinator, application_id, "APPROVED").status_code == 422
    assert decide(client, coordinator, application_id, "REJECTED").status_code == 200


def test_two_coordinators_cannot_both_decide(client, submitted, coordinator, other_coordinator):
    attempts = ((coordinator, "APPROVED"), (other_coordinator, "REJECTED"))
    with ThreadPoolExecutor(2) as pool:
        codes = list(pool.map(lambda a: decide(client, a[0], submitted["application_id"], a[1]).status_code, attempts))
    assert sorted(codes) == [200, 409]


@pytest.mark.parametrize(
    "body",
    [
        {"decision": "APPROVED"},
        {"decision": "APPROVED", "comment": "  "},
        {"decision": "REJECTED", "comment": ""},
        {"decision": "REJECTED", "comment": "x" * 1001},
        {"decision": "SUSPENDED", "comment": "x"},
        {"decision": "APPROVED", "comment": "x", "role": "SYSTEM_ADMIN"},
    ],
)
def test_invalid_decisions_are_rejected(client, submitted, coordinator, body):
    url = f"{REVIEW}/{submitted['application_id']}/decision"
    assert client.post(url, headers=coordinator, json=body).status_code == 422
    assert get_me(client, submitted["headers"])["status"] == "PENDING"


@pytest.mark.parametrize("role", [r for r in Role if r != Role.NGO_COORDINATOR])
def test_only_coordinators_can_review(client, submitted, org, make_user, role):
    make_user(role, org, "user@example.org")
    headers = login(client, "user@example.org")
    assert client.get(f"{REVIEW}/{submitted['application_id']}", headers=headers).status_code == 403
    assert decide(client, headers, submitted["application_id"], "APPROVED").status_code == 403


def test_applicant_cannot_approve_themselves_and_signing_in_is_required(client, submitted):
    assert decide(client, submitted["headers"], submitted["application_id"], "APPROVED").status_code == 403
    assert decide(client, None, submitted["application_id"], "APPROVED").status_code == 401
