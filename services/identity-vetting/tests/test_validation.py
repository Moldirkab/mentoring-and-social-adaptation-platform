import uuid

import pytest
from sqlalchemy import func, select

from app.models import User
from tests.conftest import years_ago

REGISTER = "/api/v1/mentors/register"


def error_fields(response) -> set[str]:
    return {error["field"] for error in response.json()["errors"]}


def assert_rejected(client, db, payload, field: str) -> dict:
    response = client.post(REGISTER, json=payload)
    assert response.status_code == 422, response.text
    assert response.json()["detail"] == "Validation failed"
    assert field in error_fields(response)
    # A rejected registration never creates an account.
    assert db.scalar(select(func.count(User.id))) == 0
    return response.json()


def test_applicant_under_18_is_rejected(client, db, registration_payload):
    # Turns 18 tomorrow.
    body = assert_rejected(client, db, registration_payload(birth_date=years_ago(18, days=1).isoformat()), "birth_date")
    assert "at least 18" in body["errors"][0]["message"]


def test_applicant_turning_18_today_is_accepted(client, registration_payload):
    response = client.post(REGISTER, json=registration_payload(birth_date=years_ago(18).isoformat()))
    assert response.status_code == 201


def test_birth_date_in_the_future_is_rejected(client, db, registration_payload):
    assert_rejected(client, db, registration_payload(birth_date=years_ago(-1).isoformat()), "birth_date")


def test_non_citizen_is_rejected(client, db, registration_payload):
    body = assert_rejected(client, db, registration_payload(is_citizen_kz=False), "is_citizen_kz")
    assert "citizens of Kazakhstan" in body["errors"][0]["message"]


def test_non_resident_is_rejected(client, db, registration_payload):
    assert_rejected(client, db, registration_payload(is_permanent_resident=False), "is_permanent_resident")


@pytest.mark.parametrize("email", ["not-an-email", "missing-domain@", "@example.org", ""])
def test_invalid_email_is_rejected(client, db, registration_payload, email):
    assert_rejected(client, db, registration_payload(email=email), "email")


@pytest.mark.parametrize(
    "password",
    [
        "Short1",  # too short
        "onlyletters",  # no digit
        "12345678",  # no letter
    ],
)
def test_weak_password_is_rejected(client, db, registration_payload, password):
    assert_rejected(client, db, registration_payload(password=password), "password")


@pytest.mark.parametrize("phone", ["12345", "+1 202 555 0100", "+7701123456", "phone"])
def test_invalid_phone_is_rejected(client, db, registration_payload, phone):
    assert_rejected(client, db, registration_payload(phone=phone), "phone")


@pytest.mark.parametrize("field", ["first_name", "last_name", "city", "motivation", "availability", "birth_date", "marital_status"])
def test_missing_required_field_is_rejected(client, db, registration_payload, field):
    payload = registration_payload()
    del payload[field]
    assert_rejected(client, db, payload, field)


def test_blank_name_is_rejected(client, db, registration_payload):
    assert_rejected(client, db, registration_payload(first_name="   "), "first_name")


def test_too_short_motivation_is_rejected(client, db, registration_payload):
    assert_rejected(client, db, registration_payload(motivation="Want to help"), "motivation")


def test_empty_interests_are_rejected(client, db, registration_payload):
    assert_rejected(client, db, registration_payload(interests=[]), "interests")


def test_invalid_marital_status_is_rejected(client, db, registration_payload):
    assert_rejected(client, db, registration_payload(marital_status="COHABITING"), "marital_status")


def test_invalid_meeting_format_is_rejected(client, db, registration_payload):
    assert_rejected(client, db, registration_payload(meeting_format="BY_POST"), "meeting_format")


@pytest.mark.parametrize(
    "field, value",
    [
        ("role", "NGO_COORDINATOR"),
        ("status", "APPROVED"),
        ("organisation_id", str(uuid.uuid4())),  # mentors do not belong to an organisation
    ],
)
def test_client_cannot_set_role_status_or_organisation(client, db, registration_payload, field, value):
    assert_rejected(client, db, registration_payload(**{field: value}), field)


def test_several_errors_are_reported_together(client, db, registration_payload):
    payload = registration_payload(email="bad", phone="123", is_citizen_kz=False)
    response = client.post(REGISTER, json=payload)
    assert response.status_code == 422
    assert {"email", "phone", "is_citizen_kz"} <= error_fields(response)
