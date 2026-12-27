"""Private document storage in MinIO or any other S3-compatible service."""

import io
from datetime import timedelta
from urllib.parse import quote

import urllib3
from minio import Minio
from minio.error import MinioException, S3Error
from urllib3.exceptions import HTTPError

from app.storage.base import Storage, StorageError, StorageUnavailableError

# A fixed region lets the client sign links without asking the server for it.
_REGION = "us-east-1"
_NOT_FOUND = {"NoSuchKey", "NoSuchObject", "NoSuchBucket"}


def _http_client() -> urllib3.PoolManager:
    # The library's defaults wait for minutes if the server is down.
    return urllib3.PoolManager(
        timeout=urllib3.Timeout(connect=3, read=30),
        retries=urllib3.Retry(total=1, backoff_factor=0.2),
    )


class MinioStorage(Storage):
    def __init__(
        self,
        endpoint: str,
        access_key: str,
        secret_key: str,
        bucket: str,
        secure: bool = False,
        public_endpoint: str | None = None,
    ) -> None:
        self.bucket = bucket
        self._bucket_ready = False

        def client(address: str) -> Minio:
            return Minio(
                address,
                access_key=access_key,
                secret_key=secret_key,
                secure=secure,
                region=_REGION,
                http_client=_http_client(),
            )

        self._client = client(endpoint)
        # The host name is part of the signature, so links must be signed for the address
        # the browser uses. In Docker it differs from the address the service uses.
        self._link_client = client(public_endpoint or endpoint)

    def prepare(self) -> None:
        """Create the bucket if needed and make sure it is private."""
        try:
            if not self._client.bucket_exists(self.bucket):
                self._client.make_bucket(self.bucket)
            # Without a bucket policy, only signed requests are accepted.
            self._client.delete_bucket_policy(self.bucket)
        except (MinioException, HTTPError) as exc:
            raise StorageUnavailableError("Document storage is not available") from exc
        self._bucket_ready = True

    def save(self, key: str, data: bytes, content_type: str) -> None:
        if not self._bucket_ready:  # the storage was down when the service started
            self.prepare()
        if self.exists(key):
            raise StorageError("A file with this key already exists")
        try:
            self._client.put_object(self.bucket, key, io.BytesIO(data), len(data), content_type=content_type)
        except (MinioException, HTTPError) as exc:
            raise StorageUnavailableError("Document storage is not available") from exc

    def read(self, key: str) -> bytes:
        response = None
        try:
            response = self._client.get_object(self.bucket, key)
            return response.read()
        except S3Error as exc:
            if exc.code in _NOT_FOUND:
                raise StorageError("File not found") from exc
            raise StorageUnavailableError("Document storage is not available") from exc
        except (MinioException, HTTPError) as exc:
            raise StorageUnavailableError("Document storage is not available") from exc
        finally:
            if response is not None:
                response.close()
                response.release_conn()

    def delete(self, key: str) -> None:
        try:
            self._client.remove_object(self.bucket, key)  # a missing key is not an error
        except (MinioException, HTTPError) as exc:
            raise StorageUnavailableError("Document storage is not available") from exc

    def exists(self, key: str) -> bool:
        try:
            self._client.stat_object(self.bucket, key)
            return True
        except S3Error as exc:
            if exc.code in _NOT_FOUND:
                return False
            raise StorageUnavailableError("Document storage is not available") from exc
        except (MinioException, HTTPError) as exc:
            raise StorageUnavailableError("Document storage is not available") from exc

    def signed_url(
        self, key: str, filename: str, content_type: str, expires_seconds: int, inline: bool = False
    ) -> str:
        # Both headers are part of the signature, so the holder of a link cannot change them.
        disposition = "inline" if inline else "attachment"
        return self._link_client.presigned_get_object(
            self.bucket,
            key,
            expires=timedelta(seconds=expires_seconds),
            response_headers={
                "response-content-type": content_type,
                "response-content-disposition": f"{disposition}; filename*=UTF-8''{quote(filename, safe='')}",
            },
        )
