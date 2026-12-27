"""Database models owned by the Identity & Vetting service."""

import enum
import uuid
from datetime import date, datetime, timezone

from sqlalchemy import JSON, Boolean, CheckConstraint, Date, DateTime, Enum, ForeignKey, Integer, String, Text, Uuid, false, true
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _enum(enum_cls: type[enum.Enum], name: str, length: int = 32) -> Enum:
    # Stored as VARCHAR with a CHECK constraint, so new values need only a small migration.
    return Enum(
        enum_cls,
        name=name,
        native_enum=False,
        create_constraint=True,
        length=length,
        values_callable=lambda members: [m.value for m in members],
    )


class Role(str, enum.Enum):
    MENTEE_MINOR = "MENTEE_MINOR"
    MENTEE_GRADUATE = "MENTEE_GRADUATE"
    GRADUATE_CANDIDATE = "GRADUATE_CANDIDATE"  # becomes MENTEE_GRADUATE after approval
    MENTOR_CANDIDATE = "MENTOR_CANDIDATE"
    MENTOR = "MENTOR"
    NGO_COORDINATOR = "NGO_COORDINATOR"
    SYSTEM_ADMIN = "SYSTEM_ADMIN"
    GUARDIANSHIP_OFFICER = "GUARDIANSHIP_OFFICER"
    ORPHANAGE_STAFF = "ORPHANAGE_STAFF"


MENTEE_ROLES = {Role.MENTEE_MINOR, Role.MENTEE_GRADUATE}
# Mentors do not belong to an organisation; any coordinator can review them.
MENTOR_ROLES = {Role.MENTOR_CANDIDATE, Role.MENTOR}


class ApplicationStatus(str, enum.Enum):
    DRAFT = "DRAFT"  # not submitted yet: only the applicant can see it
    PENDING = "PENDING"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"
    SUSPENDED = "SUSPENDED"


class MeetingFormat(str, enum.Enum):
    ONLINE = "ONLINE"
    OFFLINE = "OFFLINE"
    BOTH = "BOTH"


class MaritalStatus(str, enum.Enum):
    MARRIED = "MARRIED"
    NOT_MARRIED = "NOT_MARRIED"


class DocumentOwner(str, enum.Enum):
    """The person a document is about. The applicant uploads both kinds."""

    APPLICANT = "APPLICANT"
    SPOUSE = "SPOUSE"


class DocumentType(str, enum.Enum):
    # About the applicant
    ID_DOCUMENT = "ID_DOCUMENT"
    CRIMINAL_RECORD_CERTIFICATE = "CRIMINAL_RECORD_CERTIFICATE"
    HEALTH_CERTIFICATE = "HEALTH_CERTIFICATE"
    NARCOLOGY_CERTIFICATE = "NARCOLOGY_CERTIFICATE"
    PSYCHIATRIC_CERTIFICATE = "PSYCHIATRIC_CERTIFICATE"
    INCOME_CERTIFICATE = "INCOME_CERTIFICATE"
    MENTORSHIP_APPLICATION = "MENTORSHIP_APPLICATION"

    # About the applicant's spouse, only for married applicants
    SPOUSE_CONSENT = "SPOUSE_CONSENT"
    SPOUSE_HEALTH_CERTIFICATE = "SPOUSE_HEALTH_CERTIFICATE"
    SPOUSE_NARCOLOGY_CERTIFICATE = "SPOUSE_NARCOLOGY_CERTIFICATE"
    SPOUSE_PSYCHIATRIC_CERTIFICATE = "SPOUSE_PSYCHIATRIC_CERTIFICATE"
    SPOUSE_CRIMINAL_RECORD_CERTIFICATE = "SPOUSE_CRIMINAL_RECORD_CERTIFICATE"

    @property
    def owner(self) -> DocumentOwner:
        return DocumentOwner.SPOUSE if self in SPOUSE_DOCUMENT_TYPES else DocumentOwner.APPLICANT


SPOUSE_DOCUMENT_TYPES = frozenset(
    {
        DocumentType.SPOUSE_CONSENT,
        DocumentType.SPOUSE_HEALTH_CERTIFICATE,
        DocumentType.SPOUSE_NARCOLOGY_CERTIFICATE,
        DocumentType.SPOUSE_PSYCHIATRIC_CERTIFICATE,
        DocumentType.SPOUSE_CRIMINAL_RECORD_CERTIFICATE,
    }
)


def required_documents(marital_status: MaritalStatus | None, separated_from_spouse: bool) -> list[DocumentType]:
    """Documents an application needs before it can be submitted (Order No. 97, paragraph 8).

    Spouse documents are required only from married applicants. The spouse's consent is not
    required if family relations have ended or the spouses have lived apart for over a year.
    """
    required = [t for t in DocumentType if t.owner == DocumentOwner.APPLICANT]
    if marital_status == MaritalStatus.MARRIED:
        required += [t for t in DocumentType if t.owner == DocumentOwner.SPOUSE]
        if separated_from_spouse:
            required.remove(DocumentType.SPOUSE_CONSENT)
    return required


class OrganisationType(str, enum.Enum):
    NGO = "NGO"
    ORPHANAGE = "ORPHANAGE"
    BOARDING_SCHOOL = "BOARDING_SCHOOL"


# The institutions where children live or study.
CHILD_INSTITUTIONS = frozenset({OrganisationType.ORPHANAGE, OrganisationType.BOARDING_SCHOOL})


class Organisation(Base):
    __tablename__ = "organisations"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(200), unique=True)
    type: Mapped[OrganisationType] = mapped_column(_enum(OrganisationType, "organisation_type"))
    city: Mapped[str] = mapped_column(String(100))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class User(Base):
    __tablename__ = "users"
    __table_args__ = (CheckConstraint("email IS NOT NULL OR username IS NOT NULL", name="user_has_login"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    # Only children registered by their institution can have no email; they sign in with the username.
    email: Mapped[str | None] = mapped_column(String(254), unique=True, index=True)
    username: Mapped[str | None] = mapped_column(String(30), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[Role] = mapped_column(_enum(Role, "user_role"))
    organisation_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("organisations.id"), index=True
    )
    first_name: Mapped[str] = mapped_column(String(100))
    last_name: Mapped[str] = mapped_column(String(100))
    patronymic: Mapped[str | None] = mapped_column(String(100))
    birth_date: Mapped[date | None] = mapped_column(Date)
    phone: Mapped[str | None] = mapped_column(String(20))
    city: Mapped[str | None] = mapped_column(String(100))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    # Set for accounts created by someone else, until the user chooses their own password.
    must_change_password: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    temporary_password_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # False only after self-registration, until the user opens the link from the email (FR-14).
    email_verified: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true())
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    organisation: Mapped[Organisation | None] = relationship()
    mentor_profile: Mapped["MentorProfile | None"] = relationship(back_populates="user")
    mentor_application: Mapped["MentorApplication | None"] = relationship(
        back_populates="mentor", foreign_keys="MentorApplication.mentor_id"
    )
    mentee_consent: Mapped["MenteeConsent | None"] = relationship(
        back_populates="mentee", foreign_keys="MenteeConsent.mentee_id"
    )
    graduate_application: Mapped["GraduateApplication | None"] = relationship(
        back_populates="graduate", foreign_keys="GraduateApplication.graduate_id"
    )
    invitation: Mapped["Invitation | None"] = relationship(back_populates="user")
    email_links: Mapped[list["EmailLink"]] = relationship(back_populates="user", cascade="all, delete-orphan")


class Invitation(Base):
    """A link from an email for choosing a password. The row is deleted when the link is used."""

    __tablename__ = "invitations"

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))

    user: Mapped[User] = relationship(back_populates="invitation")


class LinkPurpose(str, enum.Enum):
    VERIFY_EMAIL = "VERIFY_EMAIL"
    RESET_PASSWORD = "RESET_PASSWORD"


class EmailLink(Base):
    """A link that a user asked for. The row is deleted when the link is used."""

    __tablename__ = "email_links"

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    purpose: Mapped[LinkPurpose] = mapped_column(_enum(LinkPurpose, "link_purpose"), primary_key=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))

    user: Mapped[User] = relationship(back_populates="email_links")


class MentorProfile(Base):
    __tablename__ = "mentor_profiles"

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    is_citizen_kz: Mapped[bool] = mapped_column(Boolean)
    is_permanent_resident: Mapped[bool] = mapped_column(Boolean)
    # NULL only for mentors registered before this field existed; registration requires it.
    marital_status: Mapped[MaritalStatus | None] = mapped_column(_enum(MaritalStatus, "marital_status"))
    # Married, but family relations have ended or the spouses have lived apart for over a year.
    separated_from_spouse: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    motivation: Mapped[str] = mapped_column(Text)
    experience: Mapped[str | None] = mapped_column(Text)
    education_and_skills: Mapped[str | None] = mapped_column(Text)
    interests: Mapped[list[str]] = mapped_column(JSON)
    meeting_format: Mapped[MeetingFormat] = mapped_column(_enum(MeetingFormat, "meeting_format"))
    availability: Mapped[str] = mapped_column(Text)

    user: Mapped[User] = relationship(back_populates="mentor_profile")


class MentorApplication(Base):
    __tablename__ = "mentor_applications"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    mentor_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="CASCADE"), unique=True
    )
    status: Mapped[ApplicationStatus] = mapped_column(
        _enum(ApplicationStatus, "application_status"), default=ApplicationStatus.DRAFT, index=True
    )
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Consent to personal data processing. NULL only for applications older than these fields.
    consent_given_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    consent_version: Mapped[str | None] = mapped_column(String(20))
    # The last decision. A new decision after a corrected application replaces it.
    reviewed_by_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("users.id"))
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    review_comment: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    mentor: Mapped[User] = relationship(back_populates="mentor_application", foreign_keys=[mentor_id])
    documents: Mapped[list["MentorDocument"]] = relationship(
        back_populates="application", order_by="MentorDocument.uploaded_at"
    )


class MentorDocument(Base):
    __tablename__ = "mentor_documents"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    application_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("mentor_applications.id", ondelete="CASCADE"), index=True
    )
    document_type: Mapped[DocumentType] = mapped_column(_enum(DocumentType, "document_type", length=64))
    original_filename: Mapped[str] = mapped_column(String(255))
    content_type: Mapped[str] = mapped_column(String(100))
    size_bytes: Mapped[int] = mapped_column(Integer)
    storage_key: Mapped[str] = mapped_column(String(255), unique=True)
    uploaded_by_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id"))
    uploaded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    application: Mapped[MentorApplication] = relationship(back_populates="documents")

    @property
    def owner(self) -> DocumentOwner:
        return self.document_type.owner


class ConsentRelationship(str, enum.Enum):
    """The child's legal representative who gave the consent."""

    INSTITUTION_HEAD = "INSTITUTION_HEAD"
    PARENT = "PARENT"
    GUARDIAN = "GUARDIAN"


class MenteeConsent(Base):
    """Consent of a child's legal representative to the processing of the child's personal data.

    The evidence is the reference number of the signed document, its scan, or both.
    """

    __tablename__ = "mentee_consents"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    mentee_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id", ondelete="CASCADE"), unique=True)
    given_by: Mapped[str] = mapped_column(String(200))
    relationship_to_child: Mapped[ConsentRelationship] = mapped_column(
        _enum(ConsentRelationship, "consent_relationship")
    )
    given_on: Mapped[date] = mapped_column(Date)
    reference_number: Mapped[str | None] = mapped_column(String(100))
    original_filename: Mapped[str | None] = mapped_column(String(255))
    content_type: Mapped[str | None] = mapped_column(String(100))
    size_bytes: Mapped[int | None] = mapped_column(Integer)
    storage_key: Mapped[str | None] = mapped_column(String(255), unique=True)
    recorded_by_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id"))
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    mentee: Mapped[User] = relationship(back_populates="mentee_consent", foreign_keys=[mentee_id])

    @property
    def has_scan(self) -> bool:
        return self.storage_key is not None


class AuditAction(str, enum.Enum):
    MENTEE_CREATED = "MENTEE_CREATED"
    MENTEE_VIEWED = "MENTEE_VIEWED"
    MENTEE_SUSPENDED = "MENTEE_SUSPENDED"
    MENTEE_REACTIVATED = "MENTEE_REACTIVATED"
    MENTEE_PASSWORD_RESET = "MENTEE_PASSWORD_RESET"
    CONSENT_SCAN_OPENED = "CONSENT_SCAN_OPENED"


class AuditRecord(Base):
    """Who did what with a child's data, and when (NFR-02)."""

    __tablename__ = "audit_log"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    # Not foreign keys: a record must stay even if one of the accounts is deleted.
    actor_id: Mapped[uuid.UUID] = mapped_column(Uuid)
    action: Mapped[AuditAction] = mapped_column(_enum(AuditAction, "audit_action"))
    mentee_id: Mapped[uuid.UUID] = mapped_column(Uuid, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class GraduateDocumentType(str, enum.Enum):
    """Proof that a graduate lived or studied in an institution. One of them is enough."""

    INSTITUTION_CERTIFICATE = "INSTITUTION_CERTIFICATE"
    GUARDIANSHIP_DOCUMENT = "GUARDIANSHIP_DOCUMENT"
    SCHOOL_LEAVING_CERTIFICATE = "SCHOOL_LEAVING_CERTIFICATE"


class GraduateApplication(Base):
    __tablename__ = "graduate_applications"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    graduate_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id", ondelete="CASCADE"), unique=True)
    status: Mapped[ApplicationStatus] = mapped_column(
        _enum(ApplicationStatus, "application_status"), default=ApplicationStatus.DRAFT, index=True
    )
    # Typed by the graduate: many institutions are not registered on the platform.
    institution_name: Mapped[str] = mapped_column(String(200))
    graduation_year: Mapped[int] = mapped_column(Integer)
    consent_given_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    consent_version: Mapped[str] = mapped_column(String(20))
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # The last decision. A new decision after a corrected application replaces it.
    reviewed_by_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("users.id"))
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    review_comment: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    graduate: Mapped[User] = relationship(back_populates="graduate_application", foreign_keys=[graduate_id])
    documents: Mapped[list["GraduateDocument"]] = relationship(
        back_populates="application", order_by="GraduateDocument.uploaded_at"
    )


class GraduateDocument(Base):
    __tablename__ = "graduate_documents"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    application_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("graduate_applications.id", ondelete="CASCADE"), index=True
    )
    document_type: Mapped[GraduateDocumentType] = mapped_column(
        _enum(GraduateDocumentType, "graduate_document_type", length=64)
    )
    original_filename: Mapped[str] = mapped_column(String(255))
    content_type: Mapped[str] = mapped_column(String(100))
    size_bytes: Mapped[int] = mapped_column(Integer)
    storage_key: Mapped[str] = mapped_column(String(255), unique=True)
    uploaded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    application: Mapped[GraduateApplication] = relationship(back_populates="documents")
