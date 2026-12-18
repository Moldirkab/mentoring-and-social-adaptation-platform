import uuid

import pytest
from sqlalchemy import select

from app.models import ApplicationStatus, MentorApplication, MentorDocument, MentorProfile, Role
from tests.conftest import JPG_BYTES, PDF_BYTES, PNG_BYTES, login

DOCUMENTS = "/api/v1/mentors/me/documents"


def upload(client, headers, data: bytes, filename: str = "certificate.pdf", document_type: str = "CRIMINAL_RECORD_CERTIFICATE"):
    return client.post(
        DOCUMENTS,
        headers=headers,
        data={"document_type": document_type},
        files={"file": (filename, data, "application/octet-stream")},
    )


@pytest.mark.parametrize(
    "data, filename, content_type",
    [
        (PDF_BYTES, "criminal-record.pdf", "application/pdf"),
        (JPG_BYTES, "criminal-record.jpg", "image/jpeg"),
        (PNG_BYTES, "criminal-record.png", "image/png"),
    ],
)
def test_upload_accepted_formats(client, db, storage, applicant, data, filename, content_type):
    response = upload(client, applicant["headers"], data, filename)

    assert response.status_code == 201, response.text
    body = response.json()
    assert body["document_type"] == "CRIMINAL_RECORD_CERTIFICATE"
    assert body["content_type"] == content_type
    assert body["size_bytes"] == len(data)

    document = db.scalar(select(MentorDocument).where(MentorDocument.id == body["id"]))
    assert storage.read(document.storage_key) == data
    assert str(document.uploaded_by_id) == applicant["id"]


def test_uploaded_documents_are_listed_for_the_applicant(client, applicant):
    upload(client, applicant["headers"], PDF_BYTES, "id.pdf", "ID_DOCUMENT")
    upload(client, applicant["headers"], PNG_BYTES, "health.png", "HEALTH_CERTIFICATE")

    listed = client.get(DOCUMENTS, headers=applicant["headers"]).json()
    assert [d["document_type"] for d in listed] == ["ID_DOCUMENT", "HEALTH_CERTIFICATE"]

    me = client.get("/api/v1/mentors/me", headers=applicant["headers"]).json()
    assert len(me["documents"]) == 2


def test_file_type_is_checked_by_content_not_extension(client, applicant):
    response = upload(client, applicant["headers"], b"MZ fake executable", "certificate.pdf")
    assert response.status_code == 415


def test_file_over_10_mb_is_rejected(client, applicant):
    too_big = PDF_BYTES + b"\x00" * (10 * 1024 * 1024)
    response = upload(client, applicant["headers"], too_big)
    assert response.status_code == 413


def test_empty_file_is_rejected(client, applicant):
    response = upload(client, applicant["headers"], b"")
    assert response.status_code == 422
    assert response.json()["errors"][0]["field"] == "file"


def test_unknown_document_type_is_rejected(client, applicant):
    response = upload(client, applicant["headers"], PDF_BYTES, document_type="DIPLOMA")
    assert response.status_code == 422
    assert response.json()["errors"][0]["field"] == "document_type"


def test_file_name_cannot_choose_the_storage_path(client, db, applicant):
    response = upload(client, applicant["headers"], PDF_BYTES, "../../etc/passwd.pdf")
    assert response.status_code == 201
    document = db.scalar(select(MentorDocument).where(MentorDocument.id == response.json()["id"]))
    assert document.original_filename == "passwd.pdf"
    assert ".." not in document.storage_key


def test_upload_is_blocked_when_application_is_not_pending(client, db, applicant):
    application = db.scalar(select(MentorApplication).where(MentorApplication.mentor_id == applicant["id"]))
    application.status = ApplicationStatus.REJECTED
    db.commit()

    response = upload(client, applicant["headers"], PDF_BYTES)
    assert response.status_code == 409


def test_upload_requires_authentication(client):
    response = upload(client, {}, PDF_BYTES)
    assert response.status_code == 401


def test_coordinator_cannot_use_applicant_document_upload(client, org, make_user):
    make_user(Role.NGO_COORDINATOR, org, "coordinator@example.org")
    response = upload(client, login(client, "coordinator@example.org"), PDF_BYTES)
    assert response.status_code == 403


# --- Applicant and spouse documents -----------------------------------------------------

APPLICANT_TYPES = [
    "ID_DOCUMENT",
    "CRIMINAL_RECORD_CERTIFICATE",
    "HEALTH_CERTIFICATE",
    "NARCOLOGY_CERTIFICATE",
    "PSYCHIATRIC_CERTIFICATE",
    "INCOME_CERTIFICATE",
    "MENTORSHIP_APPLICATION",
]
SPOUSE_TYPES = [
    "SPOUSE_CONSENT",
    "SPOUSE_HEALTH_CERTIFICATE",
    "SPOUSE_NARCOLOGY_CERTIFICATE",
    "SPOUSE_PSYCHIATRIC_CERTIFICATE",
    "SPOUSE_CRIMINAL_RECORD_CERTIFICATE",
]


def get_me(client, headers) -> dict:
    response = client.get("/api/v1/mentors/me", headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


@pytest.mark.parametrize("document_type", APPLICANT_TYPES)
def test_unmarried_applicant_can_upload_every_applicant_type(client, applicant, document_type):
    response = upload(client, applicant["headers"], PDF_BYTES, document_type=document_type)
    assert response.status_code == 201, response.text
    assert response.json()["document_type"] == document_type
    assert response.json()["owner"] == "APPLICANT"


@pytest.mark.parametrize("document_type", SPOUSE_TYPES)
def test_married_applicant_can_upload_every_spouse_type(client, db, married_applicant, document_type):
    response = upload(client, married_applicant["headers"], PDF_BYTES, document_type=document_type)
    assert response.status_code == 201, response.text
    assert response.json()["owner"] == "SPOUSE"

    document = db.scalar(select(MentorDocument).where(MentorDocument.id == response.json()["id"]))
    assert str(document.application.mentor_id) == married_applicant["id"]


@pytest.mark.parametrize("document_type", SPOUSE_TYPES)
def test_unmarried_applicant_cannot_upload_spouse_documents(client, db, storage, applicant, document_type):
    response = upload(client, applicant["headers"], PDF_BYTES, document_type=document_type)
    assert response.status_code == 422
    assert response.json()["errors"][0]["field"] == "document_type"
    assert db.scalar(select(MentorDocument)) is None
    assert not [p for p in storage.root.rglob("*") if p.is_file()]


def test_spouse_documents_are_rejected_when_marital_status_is_unknown(client, db, applicant):
    """Mentors registered before migration 0002 have no marital status."""
    db.get(MentorProfile, uuid.UUID(applicant["id"])).marital_status = None
    db.commit()

    assert upload(client, applicant["headers"], PDF_BYTES, document_type="SPOUSE_CONSENT").status_code == 422
    assert get_me(client, applicant["headers"])["marital_status"] is None


def test_unmarried_applicant_is_not_asked_for_spouse_documents(client, applicant):
    me = get_me(client, applicant["headers"])
    assert me["marital_status"] == "NOT_MARRIED"
    assert set(me["missing_documents"]) == set(APPLICANT_TYPES)


def test_married_applicant_is_asked_for_spouse_documents(client, married_applicant):
    me = get_me(client, married_applicant["headers"])
    assert me["marital_status"] == "MARRIED"
    assert set(me["missing_documents"]) == set(APPLICANT_TYPES + SPOUSE_TYPES)


def test_complete_documents_do_not_approve_the_mentor(client, married_applicant):
    for document_type in APPLICANT_TYPES + SPOUSE_TYPES:
        assert upload(client, married_applicant["headers"], PDF_BYTES, document_type=document_type).status_code == 201

    me = get_me(client, married_applicant["headers"])
    assert me["missing_documents"] == []
    assert me["status"] == "PENDING"
    assert me["role"] == "MENTOR_CANDIDATE"


@pytest.mark.parametrize(
    "data, expected", [(b"MZ fake executable", 415), (PDF_BYTES + b"\x00" * (10 * 1024 * 1024), 413), (b"", 422)]
)
def test_file_rules_also_apply_to_spouse_documents(client, married_applicant, data, expected):
    response = upload(client, married_applicant["headers"], data, document_type="SPOUSE_CONSENT")
    assert response.status_code == expected


def test_file_of_exactly_10_mb_is_accepted(client, applicant):
    data = PDF_BYTES + b"\x00" * (10 * 1024 * 1024 - len(PDF_BYTES))
    assert upload(client, applicant["headers"], data).status_code == 201


# --- Access to documents ----------------------------------------------------------------


def test_applicant_never_sees_documents_of_another_applicant(client, applicant, married_applicant):
    upload(client, married_applicant["headers"], PDF_BYTES, "consent.pdf", "SPOUSE_CONSENT")

    assert client.get(DOCUMENTS, headers=applicant["headers"]).json() == []
    assert get_me(client, applicant["headers"])["documents"] == []


def test_document_list_requires_authentication(client):
    assert client.get(DOCUMENTS).status_code == 401


@pytest.mark.parametrize("role", [Role.MENTEE_GRADUATE, Role.NGO_COORDINATOR, Role.SYSTEM_ADMIN])
def test_other_roles_cannot_use_applicant_document_endpoints(client, org, make_user, role):
    make_user(role, org, "other@example.org")
    headers = login(client, "other@example.org")
    assert client.get(DOCUMENTS, headers=headers).status_code == 403
    assert upload(client, headers, PDF_BYTES).status_code == 403


def test_storage_details_are_not_exposed(client, married_applicant):
    response = upload(client, married_applicant["headers"], PDF_BYTES, document_type="SPOUSE_CONSENT")
    assert "storage_key" not in response.json()
