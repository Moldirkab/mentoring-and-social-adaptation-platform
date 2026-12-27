"""Only the configured web client may call the API from a browser."""

import pytest

from app.config import Settings

CLIENT = "http://localhost:3000"


def preflight(client, origin: str, method: str = "PUT"):
    return client.options(
        "/api/v1/mentors/me",
        headers={
            "Origin": origin,
            "Access-Control-Request-Method": method,
            "Access-Control-Request-Headers": "authorization,content-type",
        },
    )


@pytest.mark.parametrize("method", ["GET", "POST", "PUT", "PATCH", "DELETE"])
def test_web_client_is_allowed(client, method):
    response = preflight(client, CLIENT, method)
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == CLIENT
    assert "access-control-allow-credentials" not in response.headers


@pytest.mark.parametrize("origin", ["http://localhost:5173", "https://evil.example", "http://localhost:3000.evil.example"])
def test_other_origins_are_not_allowed(client, origin):
    assert "access-control-allow-origin" not in preflight(client, origin).headers
    response = client.get("/api/v1/mentors/me", headers={"Origin": origin})
    assert "access-control-allow-origin" not in response.headers


def test_errors_can_be_read_by_the_web_client(client):
    response = client.get("/api/v1/mentors/me", headers={"Origin": CLIENT})
    assert response.status_code == 401
    assert response.headers["access-control-allow-origin"] == CLIENT


def test_origins_setting(monkeypatch):
    monkeypatch.setenv("CORS_ORIGINS", " http://localhost:3000/, https://app.example.org ,")
    assert Settings().allowed_origins == ["http://localhost:3000", "https://app.example.org"]
    monkeypatch.setenv("CORS_ORIGINS", "")
    assert Settings().allowed_origins == []
