"""Invitations by email (FR-48) and the email service."""

import smtplib
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

import pytest
from sqlalchemy import select

from app import mail
from app.config import get_settings
from app.mail import Mailer, MailError
from app.models import Invitation, Role, User, utcnow
from tests.conftest import TEST_PASSWORD, login
from tests.test_admin import (  # noqa: F401  (admin and created are fixtures)
    COORDINATORS,
    EMAIL,
    NEW_PASSWORD,
    admin,
    created,
    payload,
    sign_in,
)

READ = "/api/v1/auth/invitation"
ACCEPT = "/api/v1/auth/invitation/accept"


def read(client, token):
    return client.post(READ, json={"token": token})


def accept(client, token, password=NEW_PASSWORD):
    return client.post(ACCEPT, json={"token": token, "password": password})


def invite(client, headers, user_id):
    return client.post(f"{COORDINATORS}/{user_id}/invitation", headers=headers)


def expire(db):
    db.scalar(select(Invitation)).expires_at = utcnow() - timedelta(seconds=1)
    db.commit()


def test_coordinator_joins_with_the_link(client, created, mailer, org):  # noqa: F811
    assert created["email_sent"] is True
    assert created["coordinator"]["must_change_password"] is True
    [(address, text)] = mailer.sent
    assert address == EMAIL
    assert "Aigerim" in text and org.name in text and "72" in text

    shown = read(client, mailer.token()).json()
    assert (shown["email"], shown["role"], shown["organisation_name"]) == (EMAIL, "NGO_COORDINATOR", org.name)

    assert accept(client, mailer.token()).status_code == 204
    signed_in = sign_in(client, NEW_PASSWORD).json()
    assert signed_in["must_change_password"] is False


def test_link_works_once(client, created, mailer):  # noqa: F811
    token = mailer.token()
    read(client, token)  # opening the page does not use the link up
    assert accept(client, token).status_code == 204
    assert accept(client, token, "AnotherFake1").status_code == 404
    assert read(client, token).status_code == 404
    assert sign_in(client, NEW_PASSWORD).status_code == 200


def test_link_works_once_for_simultaneous_requests(client, created, mailer):  # noqa: F811
    with ThreadPoolExecutor(4) as pool:
        answers = list(pool.map(lambda n: accept(client, mailer.token(), f"FakePass{n}23").status_code, range(4)))
    assert sorted(answers) == [204, 404, 404, 404]


def test_link_expires_after_72_hours(client, created, mailer, db):  # noqa: F811
    left = db.scalar(select(Invitation)).expires_at - utcnow()
    assert timedelta(hours=71) < left <= timedelta(hours=72)
    expire(db)
    assert read(client, mailer.token()).status_code == 404
    assert accept(client, mailer.token()).status_code == 404


def test_token_is_never_returned_or_stored(client, created, mailer, db):  # noqa: F811
    assert mailer.token() not in str(created)
    assert db.scalar(select(Invitation)).token_hash != mailer.token()


def test_new_invitation_replaces_the_old_one(client, admin, created, mailer, db):  # noqa: F811
    old = mailer.token()
    expire(db)
    assert invite(client, admin, created["coordinator"]["id"]).json()["email_sent"] is True
    assert mailer.token() != old
    assert accept(client, old).status_code == 404
    assert accept(client, mailer.token()).status_code == 204


def test_weak_password_does_not_use_the_link_up(client, created, mailer):  # noqa: F811
    for weak in ("short1", "onlyletters", "       a1       "):
        response = accept(client, mailer.token(), weak)
        assert response.status_code == 422
        assert response.json()["errors"][0]["field"] == "password"
    assert accept(client, mailer.token()).status_code == 204


@pytest.mark.parametrize("body", [{}, {"token": ""}, {"token": "x" * 201}])
def test_invalid_token_is_rejected(client, body):
    assert client.post(READ, json=body).status_code == 422
    assert read(client, "unknown").status_code == 404


def test_suspended_account_cannot_be_activated(client, admin, created, mailer):  # noqa: F811
    url = f"{COORDINATORS}/{created['coordinator']['id']}"
    client.patch(url, headers=admin, json={"is_active": False})
    assert accept(client, mailer.token()).status_code == 404
    assert invite(client, admin, created["coordinator"]["id"]).status_code == 409


def test_forgotten_password_can_be_replaced(client, admin, org, make_user, mailer):  # noqa: F811
    coordinator = make_user(Role.NGO_COORDINATOR, org, EMAIL)
    assert invite(client, admin, coordinator.id).status_code == 200
    login(client, EMAIL)  # the old password works until the link is used
    assert accept(client, mailer.token()).status_code == 204
    assert sign_in(client, TEST_PASSWORD).status_code == 401
    assert sign_in(client, NEW_PASSWORD).status_code == 200


def test_account_is_created_even_if_the_email_fails(client, admin, org, mailer, db):  # noqa: F811
    mailer.broken = True
    response = client.post(COORDINATORS, headers=admin, json=payload(org))
    assert response.status_code == 201
    assert response.json()["email_sent"] is False
    mailer.broken = False
    assert invite(client, admin, response.json()["coordinator"]["id"]).json()["email_sent"] is True
    assert accept(client, mailer.token()).status_code == 204


def test_rejected_account_gets_no_email(client, admin, created, org, mailer):  # noqa: F811
    assert client.post(COORDINATORS, headers=admin, json=payload(org)).status_code == 409
    assert len(mailer.sent) == 1


# --- Email service ------------------------------------------------------------------------


class FakeSmtp:
    log: list = []

    def __init__(self, host, port, **options):
        self.log.append(("connect", host, port))

    def __enter__(self):
        return self

    def __exit__(self, *error):
        pass

    def starttls(self, context):
        self.log.append(("starttls", context.check_hostname))

    def login(self, username, password):
        self.log.append(("login", username))

    def send_message(self, message):
        self.log.append(("send", message["To"], message.get_content().strip()))


@pytest.fixture
def smtp(monkeypatch):
    for name, value in {"smtp_host": "smtp.example.org", "smtp_username": "user", "smtp_password": "fake"}.items():
        monkeypatch.setattr(get_settings(), name, value)
    monkeypatch.setattr(mail.smtplib, "SMTP", FakeSmtp)
    monkeypatch.setattr(FakeSmtp, "log", [])
    return FakeSmtp


def test_email_is_sent_through_an_encrypted_connection(smtp):
    Mailer().send("a@example.org", "Тақырып", "Сәлем")
    assert smtp.log == [
        ("connect", "smtp.example.org", 587),
        ("starttls", True),
        ("login", "user"),
        ("send", "a@example.org", "Сәлем"),
    ]


@pytest.mark.parametrize("error", [smtplib.SMTPAuthenticationError(535, b"no"), ConnectionRefusedError(), TimeoutError()])
def test_mail_server_errors_are_reported(smtp, monkeypatch, error):
    def fail(self, message):
        raise error

    monkeypatch.setattr(smtp, "send_message", fail)
    with pytest.raises(MailError):
        Mailer().send("a@example.org", "s", "t")


def test_failure_is_logged_without_the_link(smtp, monkeypatch, caplog):
    monkeypatch.setattr(get_settings(), "smtp_host", "")
    monkeypatch.setattr(mail.logger, "disabled", False)  # Alembic turns existing loggers off in the tests
    assert mail.try_send(Mailer(), "secret@example.org", "s", "http://localhost/invitation#token") is False
    assert "not sent" in caplog.text
    assert "secret" not in caplog.text and "token" not in caplog.text


def test_line_breaks_cannot_add_headers(smtp):
    with pytest.raises(MailError):
        Mailer().send("a@example.org\nBcc: b@example.org", "s", "t")
