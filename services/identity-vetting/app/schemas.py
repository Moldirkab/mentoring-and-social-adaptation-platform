"""Request and response models with validation rules."""

import re
import uuid
from datetime import date, datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.models import ApplicationStatus, DocumentOwner, DocumentType, MaritalStatus, MeetingFormat, OrganisationType, Role

MIN_MENTOR_AGE = 18
MAX_AGE = 100
PASSWORD_MIN_LENGTH = 8
PASSWORD_MAX_LENGTH = 128
ADMIN_PASSWORD_MIN_LENGTH = 12
_PHONE_RE = re.compile(r"^\+7\d{10}$")


def age_on(birth_date: date, today: date) -> int:
    years = today.year - birth_date.year
    if (today.month, today.day) < (birth_date.month, birth_date.day):
        years -= 1
    return years


def check_password_strength(value: str) -> str:
    if not re.search(r"[A-Za-z]", value) or not re.search(r"\d", value):
        raise ValueError("Password must contain at least one letter and one digit")
    return value


ShortText = Annotated[str, Field(min_length=1, max_length=100)]


class AdminCreate(BaseModel):
    """Input of the create_admin command. It is not used by any endpoint."""

    # Sign-in strips spaces around the password too, so both must do the same.
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    email: EmailStr
    password: str = Field(min_length=ADMIN_PASSWORD_MIN_LENGTH, max_length=PASSWORD_MAX_LENGTH)
    first_name: ShortText
    last_name: ShortText

    @field_validator("email")
    @classmethod
    def normalise_email(cls, value: str) -> str:
        return value.lower()

    @field_validator("password")
    @classmethod
    def password_strength(cls, value: str) -> str:
        return check_password_strength(value)


class MentorRegistrationRequest(BaseModel):
    """Personal information and questionnaire of a mentor applicant."""

    # extra="forbid" rejects unknown fields, so a client cannot send "role" or "status".
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    # Account
    email: EmailStr
    password: str = Field(min_length=PASSWORD_MIN_LENGTH, max_length=PASSWORD_MAX_LENGTH)

    # Personal information
    first_name: ShortText
    last_name: ShortText
    patronymic: str | None = Field(default=None, max_length=100)
    birth_date: date
    phone: str = Field(description="Kazakhstan mobile number, e.g. +77011234567")
    city: ShortText
    is_citizen_kz: bool = Field(description="Applicant confirms citizenship of Kazakhstan")
    is_permanent_resident: bool = Field(description="Applicant confirms permanent residence in Kazakhstan")
    marital_status: MaritalStatus = Field(description="Spouse documents are expected only if MARRIED")

    # Questionnaire
    motivation: str = Field(min_length=20, max_length=2000)
    experience: str | None = Field(default=None, max_length=2000)
    interests: list[str] = Field(min_length=1, max_length=20)
    meeting_format: MeetingFormat
    availability: str = Field(min_length=1, max_length=500)

    @field_validator("email")
    @classmethod
    def normalise_email(cls, value: str) -> str:
        return value.lower()

    @field_validator("password")
    @classmethod
    def password_strength(cls, value: str) -> str:
        return check_password_strength(value)

    @field_validator("patronymic", "experience")
    @classmethod
    def empty_to_none(cls, value: str | None) -> str | None:
        return value or None

    @field_validator("birth_date")
    @classmethod
    def adult_applicant(cls, value: date) -> date:
        today = date.today()
        if value > today:
            raise ValueError("Birth date cannot be in the future")
        age = age_on(value, today)
        if age < MIN_MENTOR_AGE:
            raise ValueError(f"Mentors must be at least {MIN_MENTOR_AGE} years old")
        if age > MAX_AGE:
            raise ValueError("Birth date is not valid")
        return value

    @field_validator("phone")
    @classmethod
    def kazakhstan_phone(cls, value: str) -> str:
        digits = re.sub(r"[\s\-()]", "", value)
        if digits.startswith("8") and len(digits) == 11:
            digits = "+7" + digits[1:]
        if not _PHONE_RE.match(digits):
            raise ValueError("Phone must be a Kazakhstan number in the format +7XXXXXXXXXX")
        return digits

    @field_validator("is_citizen_kz")
    @classmethod
    def must_be_citizen(cls, value: bool) -> bool:
        if not value:
            raise ValueError("Mentors must be citizens of Kazakhstan")
        return value

    @field_validator("is_permanent_resident")
    @classmethod
    def must_be_resident(cls, value: bool) -> bool:
        if not value:
            raise ValueError("Mentors must permanently reside in Kazakhstan")
        return value

    @field_validator("interests")
    @classmethod
    def clean_interests(cls, value: list[str]) -> list[str]:
        cleaned: list[str] = []
        for item in value:
            item = item.strip()
            if not item:
                raise ValueError("Interests cannot be empty")
            if len(item) > 50:
                raise ValueError("Each interest must be at most 50 characters")
            if item.lower() not in (c.lower() for c in cleaned):
                cleaned.append(item)
        return cleaned


class MentorRegistrationResponse(BaseModel):
    user_id: uuid.UUID
    application_id: uuid.UUID
    email: str
    role: Role
    status: ApplicationStatus


class LoginRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    email: str = Field(min_length=1, max_length=254)
    password: str = Field(min_length=1, max_length=PASSWORD_MAX_LENGTH)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    must_change_password: bool = Field(
        description="If true, only POST /auth/change-password works until the user sets a new password"
    )


class ChangePasswordRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    current_password: str = Field(min_length=1, max_length=PASSWORD_MAX_LENGTH)
    new_password: str = Field(min_length=PASSWORD_MIN_LENGTH, max_length=PASSWORD_MAX_LENGTH)

    @field_validator("new_password")
    @classmethod
    def password_strength(cls, value: str) -> str:
        return check_password_strength(value)


class OrganisationCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    name: str = Field(min_length=1, max_length=200)
    type: OrganisationType = Field(description="Coordinators work in an NGO, orphanage staff in the other two")
    city: ShortText


class OrganisationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    type: OrganisationType
    city: str
    created_at: datetime


class CoordinatorCreate(BaseModel):
    """There is no role or password field: the server sets both."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    email: EmailStr
    first_name: ShortText
    last_name: ShortText
    patronymic: str | None = Field(default=None, max_length=100)
    organisation_id: uuid.UUID

    @field_validator("email")
    @classmethod
    def normalise_email(cls, value: str) -> str:
        return value.lower()

    @field_validator("patronymic")
    @classmethod
    def empty_to_none(cls, value: str | None) -> str | None:
        return value or None


class CoordinatorOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: str
    first_name: str
    last_name: str
    patronymic: str | None
    organisation: OrganisationOut
    is_active: bool
    must_change_password: bool = Field(description="True until the user replaces the temporary password")
    created_at: datetime


class AccountStatusUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    is_active: bool = Field(description="false suspends the account, true reactivates it")


class TemporaryPassword(BaseModel):
    temporary_password: str = Field(description="Shown only once. Pass it on to the user privately")
    expires_at: datetime


class CoordinatorWithPassword(TemporaryPassword):
    coordinator: CoordinatorOut


class OrphanageStaffCreate(CoordinatorCreate):
    """Same fields as for a coordinator; the organisation must be an orphanage or boarding school."""


class OrphanageStaffOut(CoordinatorOut):
    pass


class OrphanageStaffWithPassword(TemporaryPassword):
    staff: OrphanageStaffOut


class DocumentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    document_type: DocumentType
    owner: DocumentOwner = Field(description="Whether the document is about the applicant or their spouse")
    original_filename: str
    content_type: str
    size_bytes: int
    uploaded_at: datetime


class DocumentLink(BaseModel):
    url: str = Field(description="Temporary link to the file. Anyone who has it can open the file until it expires")
    expires_in: int = Field(description="Seconds until the link expires")


class MentorMeResponse(BaseModel):
    user_id: uuid.UUID
    email: str
    role: Role
    first_name: str
    last_name: str
    patronymic: str | None
    birth_date: date | None
    phone: str | None
    city: str | None
    marital_status: MaritalStatus | None
    motivation: str
    experience: str | None
    interests: list[str]
    meeting_format: MeetingFormat
    availability: str
    application_id: uuid.UUID
    status: ApplicationStatus
    documents: list[DocumentOut]
    missing_documents: list[DocumentType] = Field(
        description="Expected documents not uploaded yet. Informational: it never changes the status."
    )


class ApplicationSummary(BaseModel):
    application_id: uuid.UUID
    mentor_id: uuid.UUID
    first_name: str
    last_name: str
    city: str | None
    meeting_format: MeetingFormat
    status: ApplicationStatus
    document_count: int
    created_at: datetime


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: str
    role: Role
    first_name: str
    last_name: str
    city: str | None
    organisation_id: uuid.UUID | None
    is_active: bool
