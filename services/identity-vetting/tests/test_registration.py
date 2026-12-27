from sqlalchemy import func, select

from app.models import ApplicationStatus, MentorApplication, MentorProfile, Role, User
from tests.conftest import confirm_email, TEST_PASSWORD, login


def test_health(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "ok"}


def test_register_mentor_creates_draft_application(client, db, registration_payload):
    response = client.post("/api/v1/mentors/register", json=registration_payload())

    assert response.status_code == 201
    body = response.json()
    assert body["role"] == "MENTOR_CANDIDATE"
    assert body["status"] == "DRAFT"
    assert body["email"] == "aliya.mentor@example.org"


def test_registration_is_saved_in_postgresql(client, db, registration_payload):
    response = client.post("/api/v1/mentors/register", json=registration_payload())
    user_id = response.json()["user_id"]

    user = db.scalar(select(User).where(User.email == "aliya.mentor@example.org"))
    assert str(user.id) == user_id
    assert user.role == Role.MENTOR_CANDIDATE
    assert user.organisation_id is None  # mentors do not belong to an organisation
    assert user.first_name == "Aliya"
    assert user.phone == "+77011234567"

    profile = db.get(MentorProfile, user.id)
    assert profile.is_citizen_kz is True
    assert profile.is_permanent_resident is True
    assert profile.interests == ["programming", "football"]

    application = db.scalar(select(MentorApplication).where(MentorApplication.mentor_id == user.id))
    assert application.status == ApplicationStatus.DRAFT


def test_password_is_stored_hashed_with_argon2id(client, db, registration_payload):
    client.post("/api/v1/mentors/register", json=registration_payload())

    user = db.scalar(select(User).where(User.email == "aliya.mentor@example.org"))
    assert user.password_hash != TEST_PASSWORD
    assert user.password_hash.startswith("$argon2id$")


def test_email_is_normalised_and_duplicates_are_rejected(client, db, registration_payload):
    first = client.post("/api/v1/mentors/register", json=registration_payload(email="Aliya.Mentor@Example.org"))
    assert first.status_code == 201
    assert first.json()["email"] == "aliya.mentor@example.org"

    second = client.post("/api/v1/mentors/register", json=registration_payload(email="ALIYA.MENTOR@example.org"))
    assert second.status_code == 409
    assert db.scalar(select(func.count(User.id))) == 1


def test_phone_with_local_prefix_is_normalised(client, registration_payload):
    response = client.post("/api/v1/mentors/register", json=registration_payload(phone="8 (701) 123-45-67"))
    assert response.status_code == 201


def test_registered_mentor_can_sign_in_and_see_own_application(client, registration_payload):
    client.post("/api/v1/mentors/register", json=registration_payload())
    confirm_email("aliya.mentor@example.org")
    headers = login(client, "aliya.mentor@example.org")

    response = client.get("/api/v1/mentors/me", headers=headers)
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "DRAFT"
    assert body["role"] == "MENTOR_CANDIDATE"
    assert body["first_name"] == "Aliya"
    assert body["documents"] == []


def test_login_errors_do_not_reveal_whether_email_exists(client, registration_payload):
    client.post("/api/v1/mentors/register", json=registration_payload())

    wrong_password = client.post(
        "/api/v1/auth/login", json={"email": "aliya.mentor@example.org", "password": "WrongPass999"}
    )
    unknown_email = client.post(
        "/api/v1/auth/login", json={"email": "nobody@example.org", "password": "WrongPass999"}
    )
    assert wrong_password.status_code == unknown_email.status_code == 401
    assert wrong_password.json() == unknown_email.json() == {"detail": "Invalid email or password"}
