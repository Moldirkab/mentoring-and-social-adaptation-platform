"""Self-registration of graduates and the coordinator's decision. All data is fake."""

import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import date

import pytest
from sqlalchemy import func, select

from app.main import app
from app.models import GraduateApplication, GraduateDocument, Role, User
from app.routers.graduates import MAX_DOCUMENTS
from app.storage import StorageUnavailableError, get_storage
from tests.conftest import confirm_email, JPG_BYTES, PDF_BYTES, TEST_PASSWORD, login, years_ago

GRADUATES = "/api/v1/graduates"
ME = f"{GRADUATES}/me"
DOCUMENTS = f"{ME}/documents"
REVIEW = "/api/v1/coordinator/graduate-applications"
EMAIL = "dana.graduate@example.org"


def answers(**overrides) -> dict:
    data = {
        "first_name": "Dana",
        "last_name": "Testova",
        "patronymic": None,
        "birth_date": years_ago(19).isoformat(),
        "phone": "8 701 123 45 67",
        "city": "Almaty",
        "institution_name": "Fake Boarding School No. 1",
        "graduation_year": date.today().year - 1,
    }
    return data | overrides


def register(client, email: str = EMAIL, **overrides):
    account = {"email": email, "password": TEST_PASSWORD, "personal_data_consent": True}
    response = client.post(f"{GRADUATES}/register", json=answers(**account | overrides))
    if response.status_code == 201:
        confirm_email(response.json()["email"])
    return response


@pytest.fixture
def graduate(client) -> dict:
    response = register(client)
    assert response.status_code == 201, response.text
    return response.json() | {"headers": login(client, EMAIL)}


def upload(client, graduate, data: bytes = PDF_BYTES, document_type: str = "SCHOOL_LEAVING_CERTIFICATE"):
    return client.post(
        DOCUMENTS,
        headers=graduate["headers"],
        data={"document_type": document_type},
        files={"file": ("proof.pdf", data, "application/pdf")},
    )


def submit(client, graduate):
    return client.post(f"{ME}/submit", headers=graduate["headers"])


@pytest.fixture
def submitted(client, graduate) -> dict:
    document = upload(client, graduate).json()
    assert submit(client, graduate).status_code == 200
    return graduate | {"document_id": document["id"]}


@pytest.fixture
def coordinator(client, org, make_user):
    make_user(Role.NGO_COORDINATOR, org, "coordinator@example.org")
    return login(client, "coordinator@example.org")


@pytest.fixture
def other_coordinator(client, other_org, make_user):
    make_user(Role.NGO_COORDINATOR, other_org, "other.coordinator@example.org")
    return login(client, "other.coordinator@example.org")


def decide(client, headers, graduate, decision: str, comment: str | None = None):
    body = {"decision": decision} | ({"comment": comment} if comment is not None else {})
    return client.post(f"{REVIEW}/{graduate['application_id']}/decision", headers=headers, json=body)


# --- Registration -----------------------------------------------------------------


def test_registration_creates_a_draft_without_mentee_access(client, db):
    response = register(client, email="Dana.Graduate@Example.org")
    assert response.status_code == 201, response.text
    assert (response.json()["role"], response.json()["status"]) == ("GRADUATE_CANDIDATE", "DRAFT")

    user = db.scalar(select(User).where(User.email == EMAIL))
    assert (user.role, user.organisation_id, user.phone) == (Role.GRADUATE_CANDIDATE, None, "+77011234567")
    assert user.password_hash != TEST_PASSWORD
    assert user.graduate_application.consent_given_at is not None
    assert user.graduate_application.consent_version.startswith("graduate-")

    me = client.get(ME, headers=login(client, EMAIL)).json()
    assert (me["institution_name"], me["documents"]) == ("Fake Boarding School No. 1", [])


@pytest.mark.parametrize("birth_date, status", [
    (years_ago(18), 201),
    (years_ago(18, days=1), 422),
    (years_ago(24, days=1), 201),
    (years_ago(24), 422),
])  # fmt: skip
def test_age_limits(client, db, birth_date, status):
    response = register(client, birth_date=birth_date.isoformat())
    assert response.status_code == status
    if status == 422:
        assert [e["field"] for e in response.json()["errors"]] == ["birth_date"]
        assert db.scalar(select(func.count(User.id))) == 0


def test_minor_gets_an_explanation(client):
    message = register(client, birth_date=years_ago(15).isoformat()).json()["errors"][0]["message"]
    assert "Staff of your orphanage or boarding school can register you" in message


@pytest.mark.parametrize("field, value", [
    ("email", "not-an-email"),
    ("password", "short1"),
    ("password", "onlyletters"),
    ("first_name", " "),
    ("phone", "12345"),
    ("institution_name", ""),
    ("graduation_year", date.today().year + 1),
    ("graduation_year", 1990),
    ("personal_data_consent", False),
    ("role", "MENTEE_GRADUATE"),
    ("status", "APPROVED"),
    ("organisation_id", str(uuid.uuid4())),
])  # fmt: skip
def test_invalid_fields_are_rejected(client, field, value):
    response = register(client, **{field: value})
    assert response.status_code == 422
    assert [e["field"] for e in response.json()["errors"]] == [field]


def test_email_must_be_unique(client, graduate, registration_payload):
    assert register(client).status_code == 409
    assert client.post("/api/v1/mentors/register", json=registration_payload(email=EMAIL)).status_code == 409


# --- Own application --------------------------------------------------------------


def test_draft_can_be_changed(client, graduate):
    response = client.put(ME, headers=graduate["headers"], json=answers(city="Astana", graduation_year=2025))
    assert response.status_code == 200, response.text
    assert (response.json()["city"], response.json()["graduation_year"]) == ("Astana", 2025)
    assert client.get(ME, headers=graduate["headers"]).json()["city"] == "Astana"


def test_submission_needs_a_document(client, graduate):
    response = submit(client, graduate)
    assert response.status_code == 422
    assert response.json()["errors"][0]["field"] == "documents"


@pytest.mark.parametrize(
    "document_type", ["INSTITUTION_CERTIFICATE", "GUARDIANSHIP_DOCUMENT", "SCHOOL_LEAVING_CERTIFICATE"]
)
def test_any_one_document_is_enough(client, graduate, db, document_type):
    assert upload(client, graduate, JPG_BYTES, document_type).status_code == 201
    response = submit(client, graduate)
    assert (response.status_code, response.json()["status"]) == (200, "PENDING")
    assert response.json()["submitted_at"] is not None
    assert response.json()["role"] == "GRADUATE_CANDIDATE"  # submitting never approves


@pytest.mark.parametrize("data, document_type, status", [
    (b"", "GUARDIANSHIP_DOCUMENT", 422),
    (b"plain text", "GUARDIANSHIP_DOCUMENT", 415),
    (b"%PDF-" + b"0" * 10 * 1024 * 1024, "GUARDIANSHIP_DOCUMENT", 413),
    (PDF_BYTES, "ID_DOCUMENT", 422),
])  # fmt: skip
def test_invalid_documents_are_rejected(client, graduate, db, data, document_type, status):
    assert upload(client, graduate, data, document_type).status_code == status
    assert db.scalar(select(func.count(GraduateDocument.id))) == 0


def test_number_of_documents_is_limited(client, graduate):
    for _ in range(MAX_DOCUMENTS):
        assert upload(client, graduate).status_code == 201
    assert upload(client, graduate).status_code == 409


def test_storage_failure_keeps_the_application_usable(client, graduate, storage):
    class Broken(type(storage)):
        def save(self, *args):
            raise StorageUnavailableError("down")

    app.dependency_overrides[get_storage] = lambda: Broken(storage.root)
    assert upload(client, graduate).status_code == 503
    app.dependency_overrides[get_storage] = lambda: storage
    assert upload(client, graduate).status_code == 201


def test_document_can_be_deleted(client, graduate, db, storage):
    document_id = upload(client, graduate).json()["id"]
    key = db.scalar(select(GraduateDocument.storage_key))
    assert storage.exists(key)
    assert client.delete(f"{DOCUMENTS}/{document_id}", headers=graduate["headers"]).status_code == 204
    assert not storage.exists(key)


def test_submitted_application_is_locked(client, submitted):
    headers = submitted["headers"]
    assert client.put(ME, headers=headers, json=answers()).status_code == 409
    assert upload(client, submitted).status_code == 409
    assert client.delete(f"{DOCUMENTS}/{submitted['document_id']}", headers=headers).status_code == 409
    assert submit(client, submitted).status_code == 409


def test_graduates_cannot_reach_each_others_documents(client, submitted):
    register(client, email="second@example.org")
    headers = login(client, "second@example.org")
    url = f"{DOCUMENTS}/{submitted['document_id']}"
    assert client.get(f"{url}/link", headers=headers).status_code == 404
    assert client.delete(url, headers=headers).status_code == 404


@pytest.mark.parametrize("role", [r for r in Role if r not in (Role.GRADUATE_CANDIDATE, Role.MENTEE_GRADUATE)])
def test_other_roles_cannot_use_graduate_endpoints(client, org, make_user, role):
    make_user(role, org, "user@example.org")
    headers = login(client, "user@example.org")
    assert client.get(ME, headers=headers).status_code == 403
    assert submit(client, {"headers": headers}).status_code == 403


# --- Review -----------------------------------------------------------------------


def test_drafts_are_hidden_from_coordinators(client, graduate, coordinator):
    url = f"{REVIEW}/{graduate['application_id']}"
    assert client.get(REVIEW, headers=coordinator).json() == []
    assert client.get(url, headers=coordinator).status_code == 404
    assert decide(client, coordinator, graduate, "APPROVED").status_code == 404


def test_every_coordinator_sees_pending_applications(client, submitted, coordinator, other_coordinator):
    for headers in (coordinator, other_coordinator):
        assert [a["graduate_id"] for a in client.get(REVIEW, headers=headers).json()] == [submitted["user_id"]]
        details = client.get(f"{REVIEW}/{submitted['application_id']}", headers=headers).json()
        assert [d["id"] for d in details["documents"]] == [submitted["document_id"]]
    assert client.get(REVIEW, headers=coordinator, params={"status": "REJECTED"}).json() == []


def test_approved_graduate_joins_the_coordinators_ngo(client, submitted, coordinator, other_coordinator, org, db):
    response = decide(client, coordinator, submitted, "APPROVED")
    assert response.status_code == 200, response.text
    assert (response.json()["status"], response.json()["role"]) == ("APPROVED", "MENTEE_GRADUATE")

    user = db.get(User, uuid.UUID(submitted["user_id"]))
    assert (user.role, user.organisation_id) == (Role.MENTEE_GRADUATE, org.id)
    application = db.scalar(select(GraduateApplication))
    assert db.get(User, application.reviewed_by_id).email == "coordinator@example.org"
    assert application.reviewed_at is not None

    assert client.get(ME, headers=submitted["headers"]).json()["status"] == "APPROVED"
    assert client.put(ME, headers=submitted["headers"], json=answers()).status_code == 409

    # Now only the graduate's own NGO sees them.
    url = f"{REVIEW}/{submitted['application_id']}"
    account = f"/api/v1/users/{submitted['user_id']}"
    link = f"{url}/documents/{submitted['document_id']}/link"
    assert [client.get(u, headers=coordinator).status_code for u in (url, account)] == [200, 200]
    assert [client.get(u, headers=other_coordinator).status_code for u in (url, account, link)] == [404, 403, 404]
    assert client.get(REVIEW, headers=other_coordinator).json() == []


def test_rejected_application_can_be_corrected_and_approved(client, submitted, coordinator, other_coordinator, db):
    for comment in (None, "", "  "):
        response = decide(client, coordinator, submitted, "REJECTED", comment)
        assert response.status_code == 422
        assert response.json()["errors"][0]["field"] == "comment"
    assert decide(client, coordinator, submitted, "REJECTED", "The scan is unreadable").status_code == 200

    me = client.get(ME, headers=submitted["headers"]).json()
    assert (me["status"], me["role"]) == ("REJECTED", "GRADUATE_CANDIDATE")
    assert me["review_comment"] == "The scan is unreadable"

    document = f"{DOCUMENTS}/{submitted['document_id']}"
    assert client.delete(document, headers=submitted["headers"]).status_code == 204
    assert upload(client, submitted).status_code == 201
    assert submit(client, submitted).json()["status"] == "PENDING"
    assert decide(client, other_coordinator, submitted, "APPROVED").json()["review_comment"] is None


def test_decision_is_possible_only_once(client, submitted, coordinator):
    assert decide(client, coordinator, submitted, "APPROVED").status_code == 200
    assert decide(client, coordinator, submitted, "REJECTED", "Changed my mind").status_code == 409


def test_two_coordinators_cannot_both_decide(client, submitted, coordinator, other_coordinator):
    with ThreadPoolExecutor(2) as pool:
        results = list(
            pool.map(lambda h: decide(client, h, submitted, "APPROVED").status_code, (coordinator, other_coordinator))
        )
    assert results.count(200) == 1
    assert set(results) <= {200, 404, 409}


@pytest.mark.parametrize("body", [{"decision": "PENDING"}, {"decision": "SUSPENDED"}, {}, {"decision": "APPROVED", "role": "X"}])
def test_invalid_decisions_are_rejected(client, submitted, coordinator, body):
    url = f"{REVIEW}/{submitted['application_id']}/decision"
    assert client.post(url, headers=coordinator, json=body).status_code == 422


@pytest.mark.parametrize("role", [r for r in Role if r != Role.NGO_COORDINATOR])
def test_only_coordinators_can_review(client, submitted, org, make_user, role):
    make_user(role, org, "user@example.org")
    headers = login(client, "user@example.org")
    url = f"{REVIEW}/{submitted['application_id']}"
    responses = [
        client.get(REVIEW, headers=headers),
        client.get(url, headers=headers),
        client.get(f"{url}/documents/{submitted['document_id']}/link", headers=headers),
        decide(client, headers, submitted, "APPROVED"),
    ]
    assert [r.status_code for r in responses] == [403] * 4


def test_signing_in_is_required(client, submitted):
    assert client.get(ME).status_code == 401
    assert client.get(REVIEW).status_code == 401
    assert decide(client, None, submitted, "APPROVED").status_code == 401


def test_document_links(client, submitted, coordinator, storage):
    class WithLinks(type(storage)):
        def signed_url(self, key, filename, content_type, expires_seconds, inline=False):
            return f"https://storage.example/{filename}?inline={inline}"

    app.dependency_overrides[get_storage] = lambda: WithLinks(storage.root)
    document = submitted["document_id"]
    for url, headers in (
        (f"{DOCUMENTS}/{document}/link", submitted["headers"]),
        (f"{REVIEW}/{submitted['application_id']}/documents/{document}/link", coordinator),
    ):
        response = client.get(url, headers=headers, params={"disposition": "inline"})
        assert response.json()["url"] == "https://storage.example/proof.pdf?inline=True"
        assert response.headers["Cache-Control"] == "no-store"

    # A document of another application is not found through this one.
    register(client, email="second@example.org")
    second = {"headers": login(client, "second@example.org")}
    foreign = upload(client, second).json()["id"]
    url = f"{REVIEW}/{submitted['application_id']}/documents/{foreign}/link"
    assert client.get(url, headers=coordinator).status_code == 404
