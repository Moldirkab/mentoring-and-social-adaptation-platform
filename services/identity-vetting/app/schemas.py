"""Request and response models with validation rules."""

import re
import uuid
from datetime import date, datetime
from typing import Annotated, Literal, Self

from fastapi import UploadFile
from pydantic import BaseModel, ConfigDict, EmailStr, Field, ValidationInfo, field_validator

from app.models import (
    ApplicationStatus,
    ConsentRelationship,
    DocumentOwner,
    DocumentType,
    GraduateApplication,
    GraduateDocumentType,
    MaritalStatus,
    MeetingFormat,
    MentorApplication,
    OrganisationType,
    Role,
    required_documents,
)

MIN_MENTOR_AGE = 18
# Mentoring of children in institutions is allowed from 10 until 18 (Order No. 97).
MIN_CHILD_AGE = 10
ADULT_AGE = 18
MAX_GRADUATE_AGE = 23
MAX_AGE = 100
PASSWORD_MIN_LENGTH = 8
PASSWORD_MAX_LENGTH = 128
ADMIN_PASSWORD_MIN_LENGTH = 12
_PHONE_RE = re.compile(r"^\+7\d{10}$")
# Starts with a letter, so an IIN or a phone number cannot be used. No "@", so it never looks like an email.
_USERNAME_RE = re.compile(r"^[a-z][a-z0-9._-]{2,29}$")


def age_on(birth_date: date, today: date) -> int:
    years = today.year - birth_date.year
    if (today.month, today.day) < (birth_date.month, birth_date.day):
        years -= 1
    return years


def check_password_strength(value: str) -> str:
    if not re.search(r"[A-Za-z]", value) or not re.search(r"\d", value):
        raise ValueError("Password must contain at least one letter and one digit")
    return value


def normalise_phone(value: str) -> str:
    digits = re.sub(r"[\s\-()]", "", value)
    if digits.startswith("8") and len(digits) == 11:
        digits = "+7" + digits[1:]
    if not _PHONE_RE.match(digits):
        raise ValueError("Phone must be a Kazakhstan number in the format +7XXXXXXXXXX")
    return digits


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


class MentorAnswers(BaseModel):
    """Personal information and questionnaire of a mentor applicant. Can be changed in a draft."""

    # extra="forbid" rejects unknown fields, so a client cannot send "role" or "status".
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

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
    separated_from_spouse: bool = Field(
        default=False,
        description="Married, but family relations have ended or the spouses have lived apart for over a year. "
        "The spouse's consent is then not required.",
    )

    # Questionnaire
    motivation: str = Field(min_length=20, max_length=2000)
    experience: str | None = Field(default=None, max_length=2000)
    education_and_skills: str | None = Field(
        default=None, max_length=1000, description="Education, profession and skills"
    )
    interests: list[str] = Field(min_length=1, max_length=20)
    meeting_format: MeetingFormat
    availability: str = Field(min_length=1, max_length=500)

    @field_validator("patronymic", "experience", "education_and_skills")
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
        return normalise_phone(value)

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

    @field_validator("separated_from_spouse")
    @classmethod
    def only_if_married(cls, value: bool, info: ValidationInfo) -> bool:
        if value and info.data.get("marital_status") == MaritalStatus.NOT_MARRIED:
            raise ValueError("Only married applicants can be separated from their spouse")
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


class NewAccount(BaseModel):
    """Account fields of people who register themselves."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    email: EmailStr
    password: str = Field(min_length=PASSWORD_MIN_LENGTH, max_length=PASSWORD_MAX_LENGTH)
    personal_data_consent: bool = Field(description="Consent to the processing of personal data")

    @field_validator("email")
    @classmethod
    def normalise_email(cls, value: str) -> str:
        return value.lower()

    @field_validator("password")
    @classmethod
    def password_strength(cls, value: str) -> str:
        return check_password_strength(value)

    @field_validator("personal_data_consent")
    @classmethod
    def consent_is_required(cls, value: bool) -> bool:
        if not value:
            raise ValueError("Consent to the processing of personal data is required")
        return value


class MentorRegistrationRequest(NewAccount, MentorAnswers):
    """The answers together with the new account and the consent."""


class MentorRegistrationResponse(BaseModel):
    user_id: uuid.UUID
    application_id: uuid.UUID
    email: str
    role: Role
    status: ApplicationStatus
    email_sent: bool = Field(
        description="The user can sign in only after opening the link from the email. If false, request another one"
    )


class LoginRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    email: str = Field(min_length=1, max_length=254, description="The email, or the username of a child")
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
    must_change_password: bool = Field(description="True until the user chooses their own password")
    created_at: datetime


class AccountStatusUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    is_active: bool = Field(description="false suspends the account, true reactivates it")


class TemporaryPassword(BaseModel):
    temporary_password: str = Field(description="Shown only once. Pass it on to the user privately")
    expires_at: datetime


class InvitationSent(BaseModel):
    """The link itself is never returned: only the owner of the email address receives it."""

    email_sent: bool = Field(description="False if the mail server did not accept the email. Send it again later")
    expires_at: datetime


class CoordinatorInvited(InvitationSent):
    coordinator: CoordinatorOut


class OrphanageStaffCreate(CoordinatorCreate):
    """Same fields as for a coordinator; the organisation must be an orphanage or boarding school."""


class OrphanageStaffOut(CoordinatorOut):
    pass


class OrphanageStaffInvited(InvitationSent):
    staff: OrphanageStaffOut


class LinkToken(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    token: str = Field(min_length=1, max_length=200, description="The part of the link after #")


class InvitationOut(BaseModel):
    email: str
    first_name: str
    last_name: str
    role: Role
    organisation_name: str
    expires_at: datetime


class LinkPassword(LinkToken):
    password: str = Field(min_length=PASSWORD_MIN_LENGTH, max_length=PASSWORD_MAX_LENGTH)

    @field_validator("password")
    @classmethod
    def password_strength(cls, value: str) -> str:
        return check_password_strength(value)


class EmailRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    email: EmailStr

    @field_validator("email")
    @classmethod
    def normalise_email(cls, value: str) -> str:
        return value.lower()


class MenteeCreate(BaseModel):
    """Form fields. There is no role, institution or password field: the server sets them."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    first_name: ShortText
    last_name: ShortText
    patronymic: str | None = Field(default=None, max_length=100)
    birth_date: date = Field(description="The child must be from 10 to 17 years old")
    username: str = Field(
        description="Used to sign in. 3-30 characters: Latin letters, digits, dot, dash or underscore, "
        "starting with a letter"
    )
    email: EmailStr | None = None
    phone: str | None = Field(default=None, description="Kazakhstan mobile number, e.g. +77011234567")

    consent_given_by: str = Field(min_length=1, max_length=200, description="Full name of the legal representative")
    consent_relationship: ConsentRelationship
    consent_date: date
    consent_reference_number: str | None = Field(
        default=None, max_length=100, description="Number of the signed document. Required if there is no scan"
    )
    consent_scan: UploadFile | None = Field(
        default=None, description="PDF, JPG or PNG. Required if there is no reference number", validate_default=True
    )

    # Forms send empty fields as empty strings.
    @field_validator("patronymic", "email", "phone", "consent_reference_number", "consent_scan", mode="before")
    @classmethod
    def empty_to_none(cls, value: object) -> object:
        return None if isinstance(value, str) and not value.strip() else value

    @field_validator("birth_date")
    @classmethod
    def child_age(cls, value: date) -> date:
        if not MIN_CHILD_AGE <= age_on(value, date.today()) < ADULT_AGE:
            raise ValueError(f"The child must be from {MIN_CHILD_AGE} to {ADULT_AGE - 1} years old")
        return value

    @field_validator("username")
    @classmethod
    def valid_username(cls, value: str) -> str:
        value = value.lower()
        if not _USERNAME_RE.match(value):
            raise ValueError(
                "Username must have 3-30 characters: Latin letters, digits, dot, dash or underscore, "
                "starting with a letter"
            )
        return value

    @field_validator("email")
    @classmethod
    def normalise_email(cls, value: str | None) -> str | None:
        return value.lower() if value else None

    @field_validator("phone")
    @classmethod
    def kazakhstan_phone(cls, value: str | None) -> str | None:
        return normalise_phone(value) if value else None

    @field_validator("consent_date")
    @classmethod
    def consent_not_in_future(cls, value: date) -> date:
        if value > date.today():
            raise ValueError("The consent date cannot be in the future")
        return value

    @field_validator("consent_scan")
    @classmethod
    def consent_evidence(cls, value: UploadFile | None, info: ValidationInfo) -> UploadFile | None:
        # The key is missing if the reference number itself is invalid; that error is enough.
        if value is None and info.data.get("consent_reference_number", "invalid") is None:
            raise ValueError("Add a scan of the consent or its reference number")
        return value


class MenteeSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    username: str
    first_name: str
    last_name: str
    patronymic: str | None
    is_active: bool
    must_change_password: bool = Field(description="True until the child replaces the temporary password")
    created_at: datetime


class MenteeConsentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    given_by: str
    relationship_to_child: ConsentRelationship
    given_on: date
    reference_number: str | None
    has_scan: bool
    recorded_by_id: uuid.UUID
    recorded_at: datetime


class MenteeOut(MenteeSummary):
    email: str | None
    birth_date: date
    phone: str | None
    organisation: OrganisationOut
    consent: MenteeConsentOut = Field(validation_alias="mentee_consent")


class MenteeWithPassword(TemporaryPassword):
    mentee: MenteeOut


class GraduateAnswers(BaseModel):
    """Can be changed in a draft and after a rejection."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    first_name: ShortText
    last_name: ShortText
    patronymic: str | None = Field(default=None, max_length=100)
    birth_date: date = Field(description=f"From {ADULT_AGE} to {MAX_GRADUATE_AGE} years old")
    phone: str = Field(description="Kazakhstan mobile number, e.g. +77011234567")
    city: ShortText
    institution_name: str = Field(min_length=1, max_length=200, description="Orphanage or boarding school")
    graduation_year: int = Field(description="The year when the graduate left the institution")

    @field_validator("patronymic")
    @classmethod
    def empty_to_none(cls, value: str | None) -> str | None:
        return value or None

    @field_validator("birth_date")
    @classmethod
    def graduate_age(cls, value: date) -> date:
        age = age_on(value, date.today())
        if age < ADULT_AGE:
            raise ValueError(
                f"You must be at least {ADULT_AGE} to register yourself. "
                "Staff of your orphanage or boarding school can register you"
            )
        if age > MAX_GRADUATE_AGE:
            raise ValueError(f"The programme is for graduates from {ADULT_AGE} to {MAX_GRADUATE_AGE} years old")
        return value

    @field_validator("phone")
    @classmethod
    def kazakhstan_phone(cls, value: str) -> str:
        return normalise_phone(value)

    @field_validator("graduation_year")
    @classmethod
    def possible_year(cls, value: int, info: ValidationInfo) -> int:
        if value > date.today().year:
            raise ValueError("The graduation year cannot be in the future")
        if "birth_date" in info.data and value <= info.data["birth_date"].year:
            raise ValueError("The graduation year must be after the birth year")
        return value


class GraduateRegistrationRequest(NewAccount, GraduateAnswers):
    """The answers together with the new account and the consent."""


class GraduateRegistrationResponse(MentorRegistrationResponse):
    pass


class GraduateDocumentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    document_type: GraduateDocumentType
    original_filename: str
    content_type: str
    size_bytes: int
    uploaded_at: datetime


class GraduateApplicationSummary(BaseModel):
    application_id: uuid.UUID
    graduate_id: uuid.UUID
    first_name: str
    last_name: str
    city: str | None
    institution_name: str
    graduation_year: int
    status: ApplicationStatus
    submitted_at: datetime | None

    @classmethod
    def from_application(cls, application: GraduateApplication) -> Self:
        return cls(**cls._values(application))

    @staticmethod
    def _values(application: GraduateApplication) -> dict:
        user = application.graduate
        return {
            "application_id": application.id,
            "graduate_id": user.id,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "city": user.city,
            "institution_name": application.institution_name,
            "graduation_year": application.graduation_year,
            "status": application.status,
            "submitted_at": application.submitted_at,
        }


class GraduateApplicationOut(GraduateApplicationSummary):
    """The whole application, for the graduate and for coordinators."""

    email: str
    role: Role
    patronymic: str | None
    birth_date: date
    phone: str | None
    consent_given_at: datetime
    reviewed_at: datetime | None
    review_comment: str | None = Field(description="Comment on the last decision, e.g. why it was rejected")
    documents: list[GraduateDocumentOut]

    @staticmethod
    def _values(application: GraduateApplication) -> dict:
        user = application.graduate
        return GraduateApplicationSummary._values(application) | {
            "email": user.email,
            "role": user.role,
            "patronymic": user.patronymic,
            "birth_date": user.birth_date,
            "phone": user.phone,
            "consent_given_at": application.consent_given_at,
            "reviewed_at": application.reviewed_at,
            "review_comment": application.review_comment,
            "documents": [GraduateDocumentOut.model_validate(d) for d in application.documents],
        }


class GraduateDecision(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    decision: Literal["APPROVED", "REJECTED"]
    comment: str | None = Field(default=None, max_length=1000, validate_default=True)

    @field_validator("comment")
    @classmethod
    def rejection_needs_a_comment(cls, value: str | None, info: ValidationInfo) -> str | None:
        if not value and info.data.get("decision") == "REJECTED":
            raise ValueError("Explain why the application is rejected")
        return value or None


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


def missing_documents(application: MentorApplication) -> list[DocumentType]:
    uploaded = {d.document_type for d in application.documents}
    profile = application.mentor.mentor_profile
    required = required_documents(profile.marital_status, profile.separated_from_spouse)
    return [t for t in required if t not in uploaded]


class MentorMeResponse(BaseModel):
    """The whole application, for the applicant and for coordinators."""

    user_id: uuid.UUID
    email: str
    role: Role
    first_name: str
    last_name: str
    patronymic: str | None
    birth_date: date | None
    phone: str | None
    city: str | None
    is_citizen_kz: bool
    is_permanent_resident: bool
    marital_status: MaritalStatus | None
    separated_from_spouse: bool
    motivation: str
    experience: str | None
    education_and_skills: str | None
    interests: list[str]
    meeting_format: MeetingFormat
    availability: str
    application_id: uuid.UUID
    status: ApplicationStatus
    submitted_at: datetime | None
    consent_given_at: datetime | None
    reviewed_at: datetime | None
    review_comment: str | None = Field(description="Comment on the last decision, e.g. why it was rejected")
    documents: list[DocumentOut]
    missing_documents: list[DocumentType] = Field(
        description="Required documents not uploaded yet. A draft can be submitted only when this list is empty."
    )

    @classmethod
    def from_application(cls, application: MentorApplication) -> Self:
        user = application.mentor
        profile = user.mentor_profile
        return cls(
            user_id=user.id,
            email=user.email,
            role=user.role,
            first_name=user.first_name,
            last_name=user.last_name,
            patronymic=user.patronymic,
            birth_date=user.birth_date,
            phone=user.phone,
            city=user.city,
            is_citizen_kz=profile.is_citizen_kz,
            is_permanent_resident=profile.is_permanent_resident,
            marital_status=profile.marital_status,
            separated_from_spouse=profile.separated_from_spouse,
            motivation=profile.motivation,
            experience=profile.experience,
            education_and_skills=profile.education_and_skills,
            interests=profile.interests,
            meeting_format=profile.meeting_format,
            availability=profile.availability,
            application_id=application.id,
            status=application.status,
            submitted_at=application.submitted_at,
            consent_given_at=application.consent_given_at,
            reviewed_at=application.reviewed_at,
            review_comment=application.review_comment,
            documents=[DocumentOut.model_validate(d) for d in application.documents],
            missing_documents=missing_documents(application),
        )


class MentorDecision(BaseModel):
    """Unlike for graduates, an approval needs a comment too (FR-04)."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    decision: Literal["APPROVED", "REJECTED"]
    comment: str = Field(min_length=1, max_length=1000)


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
    submitted_at: datetime | None


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: str | None
    username: str | None
    role: Role
    first_name: str
    last_name: str
    city: str | None
    organisation_id: uuid.UUID | None
    is_active: bool
