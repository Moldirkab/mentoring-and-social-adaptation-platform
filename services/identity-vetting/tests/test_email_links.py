"""Email verification and password reset with one-time links (FR-14)."""

from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

import pytest
from sqlalchemy import select

from app.models import EmailLink, Invitation, Role, User, utcnow
from tests.conftest import TEST_PASSWORD, login
from tests.test_admin import NEW_PASSWORD
from tests.test_graduates import answers

EMAIL = "aliya.mentor@example.org"
AUTH = "/api/v1/auth"


def sign_in(client, password=TEST_PASSWORD, email=EMAIL):
    return client.post(f"{AUTH}/login", json={"email": email, "password": password})


def verify(client, token):
    return client.post(f"{AUTH}/verify-email", json={"token": token}).status_code


def reset(client, token, password=NEW_PASSWORD):
    return client.post(f"{AUTH}/password-reset", json={"token": token, "password": password})


def ask(client, path, email=EMAIL):
    """Request a link. The answer must be the same for every address."""
    response = client.post(f"{AUTH}/{path}/request", json={"email": email})
    assert (response.status_code, response.content) == (204, b"")


def move_back(db, **ago):
    """Make all links older."""
    for link in db.scalars(select(EmailLink)):
        link.created_at -= timedelta(**ago)
        link.expires_at -= timedelta(**ago)
    db.commit()


@pytest.fixture
def registered(client, registration_payload, mailer) -> dict:
    response = client.post("/api/v1/mentors/register", json=registration_payload())
    assert response.status_code == 201, response.text
    return response.json()


@pytest.fixture
def user(make_user, org):
    return make_user(Role.NGO_COORDINATOR, org, EMAIL)


# --- Email verification -------------------------------------------------------------------


def test_new_account_signs_in_only_after_verification(client, registered, mailer):
    assert registered["email_sent"] is True
    [(address, text)] = mailer.sent
    assert address == EMAIL and "/verify-email#" in text and "24" in text
    assert "Aliya" not in text  # a stranger's address must not receive text typed by someone else

    refused = sign_in(client)
    assert refused.status_code == 403
    assert refused.json()["errors"][0]["field"] == "email"
    assert sign_in(client, "WrongPass999").status_code == 401  # says nothing about the verification

    assert verify(client, mailer.token()) == 204
    assert sign_in(client).status_code == 200
    assert verify(client, mailer.token()) == 404  # works once


def test_graduates_verify_their_email_too(client, mailer):
    account = {"email": EMAIL, "password": TEST_PASSWORD, "personal_data_consent": True}
    assert client.post("/api/v1/graduates/register", json=answers(**account)).json()["email_sent"] is True
    assert sign_in(client).status_code == 403
    assert verify(client, mailer.token()) == 204
    assert sign_in(client).status_code == 200


def test_verification_link_expires_and_can_be_sent_again(client, registered, mailer, db):
    old = mailer.token()
    move_back(db, hours=24)
    assert verify(client, old) == 404
    ask(client, "verify-email", EMAIL.upper())
    assert len(mailer.sent) == 2
    assert verify(client, old) == 404
    assert verify(client, mailer.token()) == 204
    ask(client, "verify-email")  # already verified
    assert len(mailer.sent) == 2


def test_account_is_created_even_if_the_email_fails(client, registration_payload, mailer):
    mailer.broken = True
    assert client.post("/api/v1/mentors/register", json=registration_payload()).json()["email_sent"] is False
    mailer.broken = False
    ask(client, "verify-email")  # without a pause
    assert verify(client, mailer.token()) == 204


def test_rejected_registration_sends_nothing(client, registered, registration_payload, mailer):
    assert client.post("/api/v1/mentors/register", json=registration_payload()).status_code == 409
    assert len(mailer.sent) == 1


# --- Password reset -----------------------------------------------------------------------


def test_password_reset(client, user, mailer):
    ask(client, "password-reset")
    [(address, text)] = mailer.sent
    assert address == EMAIL and "/reset-password#" in text and "60" in text
    login(client, EMAIL)  # the old password works until the link is used

    assert reset(client, mailer.token()).status_code == 204
    assert sign_in(client).status_code == 401
    assert sign_in(client, NEW_PASSWORD).json()["must_change_password"] is False
    assert reset(client, mailer.token(), "AnotherFake1").status_code == 404


def test_reset_link_expires_after_60_minutes(client, user, mailer, db):
    ask(client, "password-reset")
    move_back(db, minutes=59)
    assert reset(client, mailer.token(), "short1").status_code == 422  # still works, and is not used up
    move_back(db, minutes=1)
    assert reset(client, mailer.token()).status_code == 404
    login(client, EMAIL)


def test_reset_link_works_once_for_simultaneous_requests(client, user, mailer):
    ask(client, "password-reset")
    with ThreadPoolExecutor(4) as pool:
        codes = list(pool.map(lambda n: reset(client, mailer.token(), f"FakePass{n}23").status_code, range(4)))
    assert sorted(codes) == [204, 404, 404, 404]


def test_one_email_a_minute(client, user, mailer, db):
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(lambda _: ask(client, "password-reset"), range(4)))
    assert len(mailer.sent) == 1
    first = mailer.token()
    move_back(db, minutes=1)
    ask(client, "password-reset")
    assert len(mailer.sent) == 2
    assert reset(client, first).status_code == 404  # a new link replaces the old one
    assert reset(client, mailer.token()).status_code == 204


@pytest.mark.parametrize("path", ["verify-email", "password-reset"])
def test_no_email_for_unknown_and_suspended_accounts(client, registered, mailer, db, path):
    ask(client, path, "nobody@example.org")
    move_back(db, minutes=1)
    account = db.scalar(select(User))
    account.is_active = False
    db.commit()
    ask(client, path)
    assert len(mailer.sent) == 1  # only the one after the registration
    assert verify(client, mailer.token()) == 404


def test_no_reset_by_email_for_children(client, orphanage, make_user, mailer):
    make_user(Role.MENTEE_MINOR, orphanage, EMAIL)
    ask(client, "password-reset")
    assert mailer.sent == []


def test_owner_of_the_address_can_take_over_the_account(client, registered, mailer):
    """Someone registered with an address that is not theirs. The real owner resets the password."""
    verification = mailer.token()
    ask(client, "password-reset")
    assert reset(client, mailer.token()).status_code == 204
    assert sign_in(client).status_code == 401
    assert sign_in(client, NEW_PASSWORD).status_code == 200  # the link has also confirmed the email
    assert verify(client, verification) == 404


def test_administrator_needs_a_longer_password(client, make_user, mailer):
    make_user(Role.SYSTEM_ADMIN, None, EMAIL)
    ask(client, "password-reset")
    response = reset(client, mailer.token(), "Short1234")
    assert response.status_code == 422
    assert response.json()["errors"][0]["field"] == "password"
    assert reset(client, mailer.token(), "LongEnough1234").status_code == 204


def test_links_are_not_interchangeable_and_not_stored(client, registered, mailer, db):
    assert reset(client, mailer.token()).status_code == 404
    assert db.scalar(select(EmailLink)).token_hash != mailer.token()
    assert mailer.token() not in str(registered)
    assert verify(client, "unknown") == 404


def test_changing_the_password_cancels_earlier_links(client, user, mailer, db):
    ask(client, "password-reset")
    db.add(Invitation(user_id=user.id, token_hash="x" * 64, expires_at=utcnow() + timedelta(hours=1)))
    db.commit()
    body = {"current_password": TEST_PASSWORD, "new_password": NEW_PASSWORD}
    assert client.post(f"{AUTH}/change-password", headers=login(client, EMAIL), json=body).status_code == 204
    assert reset(client, mailer.token(), "AnotherFake1").status_code == 404
    assert db.scalar(select(Invitation).execution_options(populate_existing=True)) is None


@pytest.mark.parametrize("body", [{}, {"email": "not-an-email"}, {"email": "a@example.org", "role": "SYSTEM_ADMIN"}])
def test_invalid_requests_are_rejected(client, body):
    for path in ("verify-email", "password-reset"):
        assert client.post(f"{AUTH}/{path}/request", json=body).status_code == 422
