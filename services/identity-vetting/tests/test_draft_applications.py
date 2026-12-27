"""Draft applications: editing, deleting documents, submitting, and hiding drafts from coordinators."""

import uuid
from concurrent.futures import ThreadPoolExecutor

import pytest
from sqlalchemy import select

from app.models import ApplicationStatus, MentorApplication, MentorDocument, Role
from app.routers.mentors import CONSENT_VERSION
from app.storage import StorageUnavailableError
from tests.conftest import PDF_BYTES, login, set_status
from tests.test_documents import APPLICANT_TYPES, DOCUMENTS, SPOUSE_TYPES, get_me, upload

ME = "/api/v1/mentors/me"
SUBMIT = f"{ME}/submit"
APPLICATIONS = "/api/v1/coordinator/mentor-applications"


@pytest.fixture
def answers(registration_payload):
    def _answers(**overrides) -> dict:
        payload = registration_payload(**overrides)
        for field in ("email", "password", "personal_data_consent"):
            payload.pop(field)
        return payload

    return _answers


@pytest.fixture
def coordinator(client, org, make_user):
    make_user(Role.NGO_COORDINATOR, org, "coordinator@example.org")
    return login(client, "coordinator@example.org")


def upload_all(client, headers, types) -> None:
    for document_type in types:
        assert upload(client, headers, PDF_BYTES, document_type=document_type).status_code == 201


def stored_files(storage) -> int:
    return len([p for p in storage.root.rglob("*") if p.is_file()])


# --- Consent ----------------------------------------------------------------------------


@pytest.mark.parametrize("change", [{"personal_data_consent": False}, {"personal_data_consent": None}])
def test_registration_without_consent_is_rejected(client, db, registration_payload, change):
    payload = {k: v for k, v in registration_payload(**change).items() if v is not None or k == "patronymic"}
    response = client.post("/api/v1/mentors/register", json=payload)
    assert response.status_code == 422
    assert [e["field"] for e in response.json()["errors"]] == ["personal_data_consent"]
    assert db.scalar(select(MentorApplication)) is None


def test_consent_is_saved_with_time_and_version(client, db, applicant):
    application = db.scalar(select(MentorApplication))
    assert application.consent_given_at is not None
    assert application.consent_version == CONSENT_VERSION
    assert get_me(client, applicant["headers"])["consent_given_at"] is not None


# --- Submitting -------------------------------------------------------------------------


def test_submit_needs_every_required_document(client, applicant):
    upload_all(client, applicant["headers"], APPLICANT_TYPES[1:])

    response = client.post(SUBMIT, headers=applicant["headers"])
    assert response.status_code == 422
    assert [e["field"] for e in response.json()["errors"]] == [APPLICANT_TYPES[0]]
    assert get_me(client, applicant["headers"])["status"] == "DRAFT"


def test_submit_makes_the_application_pending_but_not_approved(client, applicant):
    upload_all(client, applicant["headers"], APPLICANT_TYPES)

    response = client.post(SUBMIT, headers=applicant["headers"])
    assert response.status_code == 200, response.text
    assert response.json()["status"] == "PENDING"
    assert response.json()["role"] == "MENTOR_CANDIDATE"
    assert response.json()["submitted_at"] is not None


def test_married_applicant_needs_spouse_documents(client, married_applicant):
    upload_all(client, married_applicant["headers"], APPLICANT_TYPES)
    response = client.post(SUBMIT, headers=married_applicant["headers"])
    assert {e["field"] for e in response.json()["errors"]} == set(SPOUSE_TYPES)

    upload_all(client, married_applicant["headers"], SPOUSE_TYPES)
    assert client.post(SUBMIT, headers=married_applicant["headers"]).status_code == 200


def test_separated_applicant_does_not_need_only_the_spouse_consent(client, married_applicant, answers):
    body = answers(marital_status="MARRIED", separated_from_spouse=True)
    me = client.put(ME, headers=married_applicant["headers"], json=body).json()
    assert set(me["missing_documents"]) == set(APPLICANT_TYPES + SPOUSE_TYPES) - {"SPOUSE_CONSENT"}


def test_nothing_can_be_changed_after_submission(client, applicant, answers):
    upload_all(client, applicant["headers"], APPLICANT_TYPES)
    document_id = get_me(client, applicant["headers"])["documents"][0]["id"]
    client.post(SUBMIT, headers=applicant["headers"])

    assert client.post(SUBMIT, headers=applicant["headers"]).status_code == 409
    assert client.put(ME, headers=applicant["headers"], json=answers()).status_code == 409
    assert client.delete(f"{DOCUMENTS}/{document_id}", headers=applicant["headers"]).status_code == 409
    assert upload(client, applicant["headers"], PDF_BYTES).status_code == 409


def test_simultaneous_submissions_succeed_only_once(client, applicant):
    upload_all(client, applicant["headers"], APPLICANT_TYPES)
    with ThreadPoolExecutor(5) as pool:
        codes = list(pool.map(lambda _: client.post(SUBMIT, headers=applicant["headers"]).status_code, range(5)))
    assert sorted(codes) == [200, 409, 409, 409, 409]


def test_simultaneous_uploads_do_not_block_the_service(client, applicant):
    with ThreadPoolExecutor(7) as pool:
        codes = list(
            pool.map(lambda t: upload(client, applicant["headers"], PDF_BYTES, document_type=t).status_code, APPLICANT_TYPES)
        )
    assert codes == [201] * 7


def test_only_applicants_can_submit(client, coordinator):
    assert client.post(SUBMIT).status_code == 401
    assert client.post(SUBMIT, headers=coordinator).status_code == 403


# --- Editing a draft --------------------------------------------------------------------


def test_draft_answers_can_be_changed(client, applicant, answers):
    body = answers(city="Taraz", phone="8 702 000 00 00", education_and_skills="Teacher, first aid", experience=None)
    response = client.put(ME, headers=applicant["headers"], json=body)
    assert response.status_code == 200, response.text
    me = get_me(client, applicant["headers"])
    assert (me["city"], me["phone"], me["education_and_skills"], me["experience"]) == (
        "Taraz", "+77020000000", "Teacher, first aid", None,
    )
    assert me["status"] == "DRAFT"


@pytest.mark.parametrize(
    "extra", [{"status": "APPROVED"}, {"role": "MENTOR"}, {"email": "new@example.org"}, {"password": "NewPass123"}]
)
def test_account_and_status_cannot_be_changed_with_the_answers(client, applicant, answers, extra):
    response = client.put(ME, headers=applicant["headers"], json=answers() | extra)
    assert response.status_code == 422


@pytest.mark.parametrize(
    "change, field",
    [
        ({"birth_date": "2020-01-01"}, "birth_date"),
        ({"is_citizen_kz": False}, "is_citizen_kz"),
        ({"motivation": "short"}, "motivation"),
        ({"education_and_skills": "a" * 1001}, "education_and_skills"),
        ({"marital_status": "NOT_MARRIED", "separated_from_spouse": True}, "separated_from_spouse"),
    ],
)
def test_changed_answers_are_validated(client, applicant, answers, change, field):
    response = client.put(ME, headers=applicant["headers"], json=answers(**change))
    assert response.status_code == 422
    assert [e["field"] for e in response.json()["errors"]] == [field]


def test_spouse_documents_are_deleted_when_no_longer_married(client, storage, married_applicant, answers):
    upload_all(client, married_applicant["headers"], ["ID_DOCUMENT", "SPOUSE_CONSENT", "SPOUSE_HEALTH_CERTIFICATE"])

    me = client.put(ME, headers=married_applicant["headers"], json=answers(marital_status="NOT_MARRIED")).json()
    assert [d["document_type"] for d in me["documents"]] == ["ID_DOCUMENT"]
    assert stored_files(storage) == 1


# --- Deleting documents -----------------------------------------------------------------


def test_document_can_be_deleted_from_a_draft(client, db, storage, applicant):
    document_id = upload(client, applicant["headers"], PDF_BYTES).json()["id"]
    assert client.delete(f"{DOCUMENTS}/{document_id}", headers=applicant["headers"]).status_code == 204
    assert db.scalar(select(MentorDocument)) is None
    assert stored_files(storage) == 0
    assert client.delete(f"{DOCUMENTS}/{document_id}", headers=applicant["headers"]).status_code == 404


def test_applicant_cannot_delete_a_document_of_another_applicant(client, storage, applicant, married_applicant):
    document_id = upload(client, married_applicant["headers"], PDF_BYTES).json()["id"]
    assert client.delete(f"{DOCUMENTS}/{document_id}", headers=applicant["headers"]).status_code == 404
    assert client.delete(f"{DOCUMENTS}/{document_id}").status_code == 401
    assert stored_files(storage) == 1


def test_record_is_kept_when_the_file_cannot_be_deleted(client, storage, applicant, monkeypatch):
    document_id = upload(client, applicant["headers"], PDF_BYTES).json()["id"]

    def fail(key):
        raise StorageUnavailableError("down")

    monkeypatch.setattr(storage, "delete", fail)
    assert client.delete(f"{DOCUMENTS}/{document_id}", headers=applicant["headers"]).status_code == 503
    assert len(get_me(client, applicant["headers"])["documents"]) == 1


# --- Coordinators do not see drafts -----------------------------------------------------


def test_draft_is_invisible_to_coordinators(client, db, applicant, coordinator):
    document_id = upload(client, applicant["headers"], PDF_BYTES).json()["id"]
    application_id = db.scalar(select(MentorApplication.id))
    base = f"{APPLICATIONS}/{application_id}/documents"

    assert client.get(APPLICATIONS, headers=coordinator).json() == []
    assert client.get(APPLICATIONS, params={"status": "DRAFT"}, headers=coordinator).json() == []
    draft = client.get(base, headers=coordinator)
    unknown = client.get(f"{APPLICATIONS}/{uuid.uuid4()}/documents", headers=coordinator)
    assert (draft.status_code, draft.json()) == (unknown.status_code, unknown.json())
    assert client.get(f"{base}/{document_id}/link", headers=coordinator).status_code == 404
    assert client.get(f"/api/v1/users/{applicant['id']}", headers=coordinator).status_code == 403

    set_status(applicant["id"], ApplicationStatus.PENDING)
    assert len(client.get(APPLICATIONS, headers=coordinator).json()) == 1
    assert len(client.get(base, headers=coordinator).json()) == 1
