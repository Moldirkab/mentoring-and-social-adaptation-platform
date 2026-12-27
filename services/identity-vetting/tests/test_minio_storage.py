import json
import time
import uuid

import httpx
import pytest
from pydantic import ValidationError

from app.config import Settings, get_settings
from app.main import app
from app.storage import MinioStorage, StorageError, StorageUnavailableError, get_storage
from tests.conftest import PDF_BYTES
from tests.test_documents import DOCUMENTS, upload


@pytest.fixture(scope="module")
def minio():
    settings = get_settings()
    if not settings.minio_access_key:
        pytest.skip("MINIO_ACCESS_KEY is not set")
    storage = MinioStorage(
        settings.minio_endpoint,
        settings.minio_access_key,
        settings.minio_secret_key,
        bucket=f"test-documents-{uuid.uuid4().hex[:12]}",
    )
    try:
        storage.prepare()
    except StorageUnavailableError:
        pytest.skip(f"MinIO is not available at {settings.minio_endpoint} with these keys")
    yield storage
    for item in storage._client.list_objects(storage.bucket, recursive=True):
        storage._client.remove_object(storage.bucket, item.object_name)
    storage._client.remove_bucket(storage.bucket)


@pytest.fixture
def key(minio) -> str:
    name = f"mentor-applications/{uuid.uuid4()}.pdf"
    minio.save(name, PDF_BYTES, "application/pdf")
    return name


def test_save_read_and_delete(minio, key):
    assert minio.exists(key)
    assert minio.read(key) == PDF_BYTES
    minio.delete(key)
    assert not minio.exists(key)
    minio.delete(key)  # a missing key is ignored
    with pytest.raises(StorageError, match="File not found"):
        minio.read(key)


def test_a_file_is_never_overwritten(minio, key):
    with pytest.raises(StorageError, match="already exists"):
        minio.save(key, b"%PDF-other", "application/pdf")
    assert minio.read(key) == PDF_BYTES


def test_signed_link_opens_the_file(minio, key):
    response = httpx.get(minio.signed_url(key, "Справка 1.pdf", "application/pdf", 60))
    assert response.status_code == 200
    assert response.content == PDF_BYTES
    assert response.headers["content-type"] == "application/pdf"
    assert response.headers["content-disposition"].startswith("attachment; filename*=UTF-8''%D0%A1")


def test_inline_link_shows_the_file_and_cannot_be_changed(minio, key):
    link = minio.signed_url(key, "Справка 1.pdf", "application/pdf", 60, inline=True)
    response = httpx.get(link)
    assert response.status_code == 200
    assert response.headers["content-type"] == "application/pdf"
    assert response.headers["content-disposition"].startswith("inline; filename*=UTF-8''%D0%A1")
    assert response.headers["x-content-type-options"] == "nosniff"
    assert httpx.get(link.replace("inline", "attachment")).status_code == 403


def test_unsigned_changed_and_expired_links_are_refused(minio, key):
    link = minio.signed_url(key, "a.pdf", "application/pdf", 60)
    assert httpx.get(link.split("?")[0]).status_code == 403
    assert httpx.get(link.replace(".pdf?", "x.pdf?")).status_code == 403

    short = minio.signed_url(key, "a.pdf", "application/pdf", 1)
    time.sleep(2.5)
    assert httpx.get(short).status_code == 403


def test_prepare_makes_a_public_bucket_private(minio, key):
    link = minio.signed_url(key, "a.pdf", "application/pdf", 60).split("?")[0]
    policy = {
        "Version": "2012-10-17",
        "Statement": [
            {
                "Effect": "Allow",
                "Principal": {"AWS": ["*"]},
                "Action": ["s3:GetObject"],
                "Resource": [f"arn:aws:s3:::{minio.bucket}/*"],
            }
        ],
    }
    minio._client.set_bucket_policy(minio.bucket, json.dumps(policy))
    assert httpx.get(link).status_code == 200
    minio.prepare()
    assert httpx.get(link).status_code == 403


def test_links_use_the_public_address(minio):
    settings = get_settings()
    storage = MinioStorage(
        "minio:9000", settings.minio_access_key, settings.minio_secret_key, "docs", public_endpoint="files.test:9000"
    )
    link = storage.signed_url("k.pdf", "k.pdf", "application/pdf", 60)
    assert link.startswith("http://files.test:9000/docs/k.pdf?")


def test_upload_and_open_through_the_api(client, applicant, minio):
    app.dependency_overrides[get_storage] = lambda: minio
    document_id = upload(client, applicant["headers"], PDF_BYTES).json()["id"]
    link = client.get(f"{DOCUMENTS}/{document_id}/link", headers=applicant["headers"]).json()
    assert httpx.get(link["url"]).content == PDF_BYTES


def test_server_that_is_down_fails_quickly(client, applicant):
    app.dependency_overrides[get_storage] = lambda: MinioStorage("localhost:1", "key", "secret", "bucket")
    started = time.monotonic()
    assert upload(client, applicant["headers"], PDF_BYTES).status_code == 503
    assert time.monotonic() - started < 10
    assert client.get(DOCUMENTS, headers=applicant["headers"]).json() == []


def test_settings_reject_missing_keys_and_long_links():
    with pytest.raises(ValidationError, match="MINIO_ACCESS_KEY"):
        Settings(_env_file=None, jwt_secret="x", storage_backend="minio", minio_access_key="", minio_secret_key="")
    with pytest.raises(ValidationError):
        Settings(_env_file=None, jwt_secret="x", document_link_seconds=301)
