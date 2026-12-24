import uuid

import pytest

from app.main import app
from app.models import Role
from app.storage import StorageUnavailableError, get_storage
from tests.conftest import PDF_BYTES, login
from tests.test_documents import DOCUMENTS, upload


@pytest.fixture
def signing_storage(storage, monkeypatch):
    monkeypatch.setattr(
        storage, "signed_url", lambda key, filename, content_type, seconds: f"https://storage.test/{key}?s={seconds}",
        raising=False,
    )
    return storage


@pytest.fixture
def coordinator(client, org, make_user):
    make_user(Role.NGO_COORDINATOR, org, "coordinator@example.org")
    return login(client, "coordinator@example.org")


def application_id(client, headers) -> str:
    return client.get("/api/v1/coordinator/mentor-applications", headers=headers).json()[0]["application_id"]


def test_applicant_gets_a_link_to_own_document(client, applicant, signing_storage):
    document_id = upload(client, applicant["headers"], PDF_BYTES).json()["id"]
    response = client.get(f"{DOCUMENTS}/{document_id}/link", headers=applicant["headers"])
    assert response.status_code == 200, response.text
    assert response.json()["expires_in"] == 300
    assert response.json()["url"].endswith("?s=300")
    assert response.headers["Cache-Control"] == "no-store"


def test_applicant_cannot_get_a_link_to_another_applicants_document(
    client, applicant, married_applicant, signing_storage
):
    document_id = upload(client, married_applicant["headers"], PDF_BYTES).json()["id"]
    response = client.get(f"{DOCUMENTS}/{document_id}/link", headers=applicant["headers"])
    assert response.status_code == 404


def test_coordinator_lists_documents_and_gets_a_link(client, applicant, coordinator, signing_storage):
    document_id = upload(client, applicant["headers"], PDF_BYTES).json()["id"]
    base = f"/api/v1/coordinator/mentor-applications/{application_id(client, coordinator)}/documents"

    listed = client.get(base, headers=coordinator)
    assert [d["id"] for d in listed.json()] == [document_id]
    assert "storage_key" not in listed.json()[0]
    assert client.get(f"{base}/{document_id}/link", headers=coordinator).status_code == 200


def test_document_must_belong_to_the_application_in_the_path(client, applicant, coordinator, signing_storage):
    document_id = upload(client, applicant["headers"], PDF_BYTES).json()["id"]
    url = f"/api/v1/coordinator/mentor-applications/{uuid.uuid4()}/documents"
    assert client.get(url, headers=coordinator).status_code == 404
    assert client.get(f"{url}/{document_id}/link", headers=coordinator).status_code == 404


@pytest.mark.parametrize("role", [Role.MENTEE_GRADUATE, Role.SYSTEM_ADMIN])
def test_other_roles_cannot_open_documents(client, applicant, org, make_user, coordinator, signing_storage, role):
    document_id = upload(client, applicant["headers"], PDF_BYTES).json()["id"]
    base = f"/api/v1/coordinator/mentor-applications/{application_id(client, coordinator)}/documents"
    make_user(role, org, "other@example.org")
    other = login(client, "other@example.org")
    for url in (base, f"{base}/{document_id}/link", f"{DOCUMENTS}/{document_id}/link"):
        assert client.get(url, headers=other).status_code == 403
        assert client.get(url).status_code == 401
    # A mentor applicant cannot use the coordinator endpoints either.
    assert client.get(base, headers=applicant["headers"]).status_code == 403
    assert client.get(f"{base}/{document_id}/link", headers=applicant["headers"]).status_code == 403


def test_missing_file_returns_404(client, applicant, signing_storage):
    document_id = upload(client, applicant["headers"], PDF_BYTES).json()["id"]
    for path in list(signing_storage.root.rglob("*.pdf")):
        path.unlink()
    response = client.get(f"{DOCUMENTS}/{document_id}/link", headers=applicant["headers"])
    assert response.status_code == 404


def test_local_storage_has_no_links(client, applicant):
    document_id = upload(client, applicant["headers"], PDF_BYTES).json()["id"]
    assert client.get(f"{DOCUMENTS}/{document_id}/link", headers=applicant["headers"]).status_code == 501


def test_storage_outage_returns_503_and_saves_no_record(client, applicant, storage, monkeypatch):
    document_id = upload(client, applicant["headers"], PDF_BYTES).json()["id"]

    def down(*args):
        raise StorageUnavailableError("down")

    monkeypatch.setattr(storage, "save", down)
    monkeypatch.setattr(storage, "exists", down)
    assert app.dependency_overrides[get_storage]() is storage
    assert upload(client, applicant["headers"], PDF_BYTES).status_code == 503
    assert client.get(f"{DOCUMENTS}/{document_id}/link", headers=applicant["headers"]).status_code == 503
    assert len(client.get(DOCUMENTS, headers=applicant["headers"]).json()) == 1
