# Identity & Vetting Service

Responsible for user identity, authentication, authorization, and mentor verification.

- User registration and login
- JWT authentication and role-based access control (RBAC)
- Mentor applications and document verification
- Mentor approval and vetting workflow
- Consent and access-control checks

**Implemented so far:** mentor self-registration, sign-in, the applicant's own application and
document uploads, private document storage in MinIO with temporary links, the coordinator's list of
applications and their documents, organisations, coordinator and orphanage staff accounts managed by the administrator,
invitations by email, email verification, password reset, temporary passwords for children, registration of children by staff of their institution, self-registration of
graduates, the coordinator's decision on applications of mentors and graduates, an audit log of access to children's
data, and role/organisation checks.

## Folders

- `app/` — service source code
  - `routers/` — API endpoints (`auth`, `mentors`, `mentees`, `graduates`, `coordinator`, `admin`, `users`)
  - `storage/` — storage interface (`base.py`), MinIO (`minio.py`) and a local private folder (`local.py`)
  - `document_links.py` — temporary links to documents; `uploads.py` — checks of uploaded files
  - `accounts.py` — setting passwords; `audit.py` — audit log
  - `mail.py` — sending emails through SMTP; `invitations.py` — invitations to new accounts;
    `email_links.py` — links for confirming an email and resetting a password
  - `models.py`, `schemas.py`, `security.py`, `dependencies.py`, `errors.py`, `seed.py`
  - `create_admin.py` — command that creates the first system administrator
- `migrations/` — Alembic database migrations
- `tests/` — service tests
- `docker/initdb/` — creates the test database when the PostgreSQL container starts for the first time

## Running the service

Requirements: Docker Desktop. All commands are run from `services/identity-vetting/`.

First create a local `.env` file and set `MINIO_ACCESS_KEY` (at least 3 characters) and
`MINIO_SECRET_KEY` (at least 8 characters) in it:

```bash
cp .env.example .env
```

```bash
docker compose up -d --build
```

This starts PostgreSQL 16 (on host port 5433), the document storage (port 9000, web console on port 9001),
Mailpit (port 8025), which catches emails instead of sending them, and the API (on port 8000), and applies the migrations.

Load fake demo data (two NGOs, one orphanage, two coordinators, one orphanage staff member, one graduate mentee):

```bash
docker compose exec api python -m app.seed
```

All demo accounts use the fake password `DemoPass123`.

### Create the first system administrator

```bash
docker compose exec api python -m app.create_admin
```

The command asks for an email, a name and a password (at least 12 characters, with a letter and a digit).
The password is hidden while typing and only its Argon2id hash is stored.

- There is no API endpoint for this. Only someone with access to the server can run the command.
- It works only while no administrator exists, including deactivated ones. Running it again changes nothing.
- If the email belongs to another account, it refuses. It never changes the role of an existing account.
- A forgotten password can be reset by email, so use an address that you can open.

Databases filled by an older version of `app.seed` still contain the demo administrator `admin@example.org`,
whose password is public. Never use such a database for real data.

- Health check: <http://localhost:8000/health>
- Interactive API documentation (Swagger UI): <http://localhost:8000/docs>
- OpenAPI specification: <http://localhost:8000/openapi.json>
- Storage console: <http://localhost:9001> (sign in with the two MinIO keys from `.env`)
- Caught emails: <http://localhost:8025>

To send real emails, set the `SMTP_...` values and `EMAIL_FROM` in `.env`, as shown in `.env.example`, and run
`docker compose up -d` again. Gmail needs 2-Step Verification and an app password. Links in emails start with `WEB_URL`:
with `http://localhost:3000` they open only on the computer where the web client runs.

Stop the service:

```bash
docker compose down
```

## Running the tests

The tests use a real PostgreSQL database (`identity_vetting_test` in the compose `db` service).

```bash
docker compose up -d --wait db minio
python3.12 -m venv .venv
.venv/bin/pip install -e ".[dev]"
.venv/bin/pytest
```

Set `TEST_DATABASE_URL` to use another database. The tests create and drop their own tables.

Most tests keep files in a temporary folder. `tests/test_minio_storage.py` uses the compose `minio` service
with a temporary bucket, and is skipped if that service is not running.

## Configuration

Settings come from environment variables or a local `.env` file. Docker Compose and the tests set their own
development values. To run the API, the seed script or Alembic without Docker, first copy `.env.example` to
`.env` and set `JWT_SECRET`; the service does not start without it. Never commit `.env`.

| Variable             | Default                                                                 | Meaning                               |
| -------------------- | ----------------------------------------------------------------------- | ------------------------------------- |
| `DATABASE_URL`       | `postgresql+psycopg://identity:identity@localhost:5433/identity_vetting` | PostgreSQL connection                 |
| `JWT_SECRET`         | none, **required**                                                      | Secret for signing access tokens      |
| `JWT_EXPIRE_MINUTES` | `15`                                                                    | Access token lifetime (NFR-01)        |
| `TEMPORARY_PASSWORD_HOURS` | `72`                                                              | Lifetime of a temporary password      |
| `INVITATION_HOURS`   | `72`                                                                    | Lifetime of an invitation; 72 is the maximum (FR-48) |
| `EMAIL_VERIFICATION_HOURS` | `24`                                                              | Lifetime of a link for confirming an email |
| `PASSWORD_RESET_MINUTES` | `60`                                                                | Lifetime of a link for resetting a password; 60 is the maximum (FR-14) |
| `WEB_URL`            | `http://localhost:3000`                                                 | Address of the web client, used in links in emails |
| `SMTP_HOST`, `SMTP_PORT` | empty, `587` (`mailpit`, `1025` in Docker Compose)                  | Mail server; empty means that emails are not sent |
| `SMTP_SECURITY`      | `starttls` (`none` in Docker Compose)                                   | `starttls`, `tls`, or `none` for a local test server |
| `SMTP_USERNAME`, `SMTP_PASSWORD` | empty                                                       | Mail account, if the server needs one |
| `EMAIL_FROM`         | `Guiding Star <no-reply@example.org>`                                   | Sender of the emails                  |
| `MAX_UPLOAD_MB`      | `10`                                                                    | Maximum document size (NFR-16)        |
| `CORS_ORIGINS`       | empty (`http://localhost:3000` in Docker Compose)                       | Web clients that may call the API from a browser, separated by commas |
| `STORAGE_BACKEND`    | `local` (`minio` in Docker Compose)                                     | Where documents are stored            |
| `STORAGE_DIR`        | `./storage`                                                             | Private folder of the `local` backend |
| `MINIO_ENDPOINT`     | `localhost:9000`                                                        | Storage address used by the service   |
| `MINIO_PUBLIC_ENDPOINT` | same as `MINIO_ENDPOINT`                                             | Storage address used in the links     |
| `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY` | none, **required** for `minio` and Docker Compose     | Storage keys                          |
| `MINIO_BUCKET`       | `mentor-documents`                                                      | Bucket, created at startup            |
| `MINIO_SECURE`       | `false`                                                                 | `true` to use HTTPS                   |
| `DOCUMENT_LINK_SECONDS` | `300`                                                                | Lifetime of a link; 300 is the maximum (NFR-16) |

## API

Base path: `/api/v1`. Protected endpoints need the header `Authorization: Bearer <access_token>`.
The full, always up-to-date description is the generated OpenAPI specification at `/docs`.

| Method | Path                               | Who can call it                 | Purpose                                        |
| ------ | ---------------------------------- | ------------------------------- | ---------------------------------------------- |
| POST   | `/mentors/register`                | Anyone                          | Create an account and a draft application      |
| POST   | `/auth/login`                      | Anyone                          | Sign in and get an access token                |
| POST   | `/auth/verify-email`               | Anyone with the link            | Confirm the email of a new account             |
| POST   | `/auth/verify-email/request`       | Anyone                          | Send the link for confirming an email again    |
| POST   | `/auth/password-reset/request`     | Anyone                          | Send a link for choosing a new password        |
| POST   | `/auth/password-reset`             | Anyone with the link            | Choose a new password                          |
| POST   | `/auth/change-password`            | Any signed-in user              | Change own password                            |
| GET    | `/mentors/me`                      | `MENTOR_CANDIDATE`, `MENTOR`    | Own profile, application status and documents  |
| PUT    | `/mentors/me`                      | `MENTOR_CANDIDATE`, `MENTOR`    | Change the answers of a draft or rejected application |
| POST   | `/mentors/me/submit`               | `MENTOR_CANDIDATE`, `MENTOR`    | Submit the application for review              |
| POST   | `/mentors/me/documents`            | `MENTOR_CANDIDATE`, `MENTOR`    | Upload an application document                 |
| GET    | `/mentors/me/documents`            | `MENTOR_CANDIDATE`, `MENTOR`    | List own documents                             |
| GET    | `/mentors/me/documents/{document_id}/link` | `MENTOR_CANDIDATE`, `MENTOR` | Temporary link to an own document         |
| DELETE | `/mentors/me/documents/{document_id}` | `MENTOR_CANDIDATE`, `MENTOR` | Delete a document from a draft or rejected application |
| GET    | `/coordinator/mentor-applications` | `NGO_COORDINATOR`               | All submitted mentor applications              |
| GET    | `/coordinator/mentor-applications/{application_id}` | `NGO_COORDINATOR` | One application: answers and documents     |
| POST   | `/coordinator/mentor-applications/{application_id}/decision` | `NGO_COORDINATOR` | Approve or reject              |
| GET    | `/coordinator/mentor-applications/{application_id}/documents` | `NGO_COORDINATOR` | Documents of an application       |
| GET    | `/coordinator/mentor-applications/{application_id}/documents/{document_id}/link` | `NGO_COORDINATOR` | Temporary link to a document |
| POST, GET | `/admin/organisations`          | `SYSTEM_ADMIN`                  | Add or list organisations                      |
| POST, GET | `/admin/coordinators`           | `SYSTEM_ADMIN`                  | Create or list coordinators                    |
| PATCH  | `/admin/coordinators/{coordinator_id}` | `SYSTEM_ADMIN`              | Suspend or reactivate a coordinator            |
| POST   | `/admin/coordinators/{coordinator_id}/invitation` | `SYSTEM_ADMIN` | Send a new invitation                    |
| POST, GET | `/admin/orphanage-staff`        | `SYSTEM_ADMIN`                  | Create or list orphanage and boarding school staff |
| PATCH  | `/admin/orphanage-staff/{staff_id}` | `SYSTEM_ADMIN`                 | Suspend or reactivate a staff member           |
| POST   | `/admin/orphanage-staff/{staff_id}/invitation` | `SYSTEM_ADMIN` | Send a new invitation                       |
| POST, GET | `/mentees`                      | `ORPHANAGE_STAFF`               | Register or list the children of own institution |
| GET, PATCH | `/mentees/{mentee_id}`         | `ORPHANAGE_STAFF`               | A child's profile; suspend or reactivate       |
| GET    | `/mentees/{mentee_id}/consent/link` | `ORPHANAGE_STAFF`              | Temporary link to the consent scan             |
| POST   | `/mentees/{mentee_id}/temporary-password` | `ORPHANAGE_STAFF`        | New temporary password                         |
| POST   | `/graduates/register`              | Anyone                          | Create an account and a draft application of a graduate |
| GET, PUT | `/graduates/me`                  | `GRADUATE_CANDIDATE`, `MENTEE_GRADUATE` | Own application; change it             |
| POST   | `/graduates/me/submit`             | same                            | Submit the application for review              |
| POST   | `/graduates/me/documents`          | same                            | Upload a document                              |
| DELETE | `/graduates/me/documents/{document_id}` | same                       | Delete a document                              |
| GET    | `/graduates/me/documents/{document_id}/link` | same                  | Temporary link to an own document              |
| GET    | `/coordinator/graduate-applications` | `NGO_COORDINATOR`             | Submitted applications of graduates            |
| GET    | `/coordinator/graduate-applications/{application_id}` | `NGO_COORDINATOR` | One application and its documents         |
| GET    | `/coordinator/graduate-applications/{application_id}/documents/{document_id}/link` | `NGO_COORDINATOR` | Temporary link to a document |
| POST   | `/coordinator/graduate-applications/{application_id}/decision` | `NGO_COORDINATOR` | Approve or reject            |
| GET    | `/users/{user_id}`                 | Self, coordinator, admin (see below) | Account data of a user                    |
| GET    | `/health`                          | Anyone                          | Service and database status                    |

### POST /api/v1/mentors/register

Creates the account (role `MENTOR_CANDIDATE`), the mentor profile and an application with status
`DRAFT`. The applicant then signs in, uploads the documents and submits the application:

```text
register → DRAFT → (documents, corrections) → submit → PENDING → APPROVED / REJECTED, later SUSPENDED
```

A draft can be changed only by its applicant, and coordinators cannot see it. After submission the answers and
documents are locked. The role becomes `MENTOR` only after a coordinator approves the application. A rejected
applicant can correct the application and submit it again. Applications created before drafts existed keep their status.

Mentors do not belong to an organisation, so any coordinator can review and approve any mentor.

Request body (JSON):

| Field                   | Type                             | Rules                                                     |
| ----------------------- | -------------------------------- | --------------------------------------------------------- |
| `email`                 | string                           | Valid email; stored in lower case; must be unique         |
| `password`              | string                           | 8–128 characters, at least one letter and one digit       |
| `first_name`            | string                           | 1–100 characters                                          |
| `last_name`             | string                           | 1–100 characters                                          |
| `patronymic`            | string, optional                 | Up to 100 characters                                      |
| `birth_date`            | date (`YYYY-MM-DD`)              | Applicant must be at least 18; not in the future          |
| `phone`                 | string                           | Kazakhstan number; `+77011234567` or `8 701 123 45 67`    |
| `city`                  | string                           | 1–100 characters                                          |
| `is_citizen_kz`         | boolean                          | Must be `true`                                            |
| `is_permanent_resident` | boolean                          | Must be `true`                                            |
| `marital_status`        | `MARRIED` \| `NOT_MARRIED`        | Spouse documents are accepted only if `MARRIED`           |
| `separated_from_spouse` | boolean, optional                | `true` only if `MARRIED`; the spouse's consent is then not required |
| `motivation`            | string                           | 20–2000 characters                                        |
| `experience`            | string, optional                 | Up to 2000 characters                                     |
| `education_and_skills`  | string, optional                 | Education, profession and skills; up to 1000 characters   |
| `interests`             | list of strings                  | 1–20 items, each up to 50 characters                      |
| `meeting_format`        | `ONLINE` \| `OFFLINE` \| `BOTH`   |                                                           |
| `availability`          | string                           | 1–500 characters                                          |
| `personal_data_consent` | boolean                          | Must be `true`; the time and the version of the consent text are saved |

Unknown fields (for example `role`, `status` or `organisation_id`) are rejected.

Response `201 Created`:

```json
{
  "user_id": "90e9e5eb-16b0-4bbd-8115-47796bab618a",
  "application_id": "3987d8f3-ad48-43a2-9342-3bb9ff0cbc95",
  "email": "demo.mentor@example.org",
  "role": "MENTOR_CANDIDATE",
  "status": "DRAFT",
  "email_sent": true
}
```

The user can sign in only after confirming the email (see [Email verification and password reset](#email-verification-and-password-reset)).

Errors: `409` if the email is already registered, `422` for validation errors.

### POST /api/v1/auth/login

Body: `{"email": "...", "password": "..."}`. A child can send their username in the field `email`. Returns
`{"access_token": "...", "token_type": "bearer", "expires_in": 900, "must_change_password": false}`.
A wrong email or password returns `401 {"detail": "Invalid email or password"}`, so the response does not reveal
whether the email exists.

If the password is correct, `403` means that it is a temporary one that has expired, or that the email is not confirmed
yet. In the second case the response also has `"errors": [{"field": "email", ...}]`.

### Email verification and password reset

FR-14. Both use a one-time link from an email. Only a SHA-256 hash of the token is stored, and a new link cancels the
earlier one.

**Verification.** `POST /mentors/register` and `POST /graduates/register` send a link `WEB_URL/verify-email#<token>`,
which works for 24 hours. The web client sends the token to `POST /auth/verify-email` as `{"token": "..."}`. Until then
signing in returns `403`. Accounts created by the administrator or by staff, and accounts that existed before migration
`0010`, do not need this step.

**Password reset.** `POST /auth/password-reset/request` with `{"email": "..."}` sends a link
`WEB_URL/reset-password#<token>`, which works for 60 minutes. The web client then calls `POST /auth/password-reset` with
`{"token": "...", "password": "..."}`. The old password works until the link is used. Resetting also confirms the email
and cancels an invitation. Access tokens issued earlier stay valid until they expire (15 minutes).

- Both `/request` endpoints always return `204`, so they do not reveal which accounts exist. They send at most one email
  a minute to an address, and none to suspended accounts.
- Children cannot reset a password by email: staff give them a new temporary one.
- `404` means that a link is unknown, used or expired; `422` means a weak password (administrators need 12 characters).

### Coordinator and orphanage staff accounts

Coordinators and staff of orphanages and boarding schools cannot register themselves. The administrator creates each account:

1. Add the organisation: `POST /admin/organisations` with `{"name": "...", "type": "...", "city": "..."}`.
   The type is `NGO`, `ORPHANAGE` or `BOARDING_SCHOOL`. `GET /admin/organisations?type=ORPHANAGE` filters the list.
2. Create the account: `POST /admin/coordinators` (organisation of type `NGO`) or `POST /admin/orphanage-staff`
   (`ORPHANAGE` or `BOARDING_SCHOOL`) with `email`, `first_name`, `last_name`, optional
   `patronymic` and `organisation_id`. The server sets the role.
3. The service sends an email with a one-time link: `WEB_URL/invitation#<token>` (FR-48). The response contains
   `email_sent` and `expires_at`, but never the link.
4. The user opens the link and chooses a password. The web client calls `POST /auth/invitation` with `{"token": "..."}`
   to show whose account it is, and `POST /auth/invitation/accept` with `{"token": "...", "password": "..."}`
   (`204` on success). Then the user signs in with the email and the new password.

The link works once and expires after 72 hours; after that both endpoints return `404`. Only a SHA-256 hash of the token
is stored. If `email_sent` is `false`, the account exists, but the mail server did not accept the email.

`POST /admin/coordinators/{coordinator_id}/invitation` or `/admin/orphanage-staff/{staff_id}/invitation` sends a new
link and cancels the earlier one. The current password works until the new link is used. `409` means that the account is suspended.

`PATCH /admin/coordinators/{coordinator_id}` or `/admin/orphanage-staff/{staff_id}` with `{"is_active": false}`
suspends an account at once, even if the user is signed in. Its link stops working too.

Errors: `409` for an organisation name or email that already exists, `422` for invalid fields, an unknown
organisation or one of the wrong type, `404` if the ID does not belong to an account of that kind.

### Changing a password

Every user can call `POST /auth/change-password` with `{"current_password": "...", "new_password": "..."}` (`204` on
success). Children receive a temporary password; while `must_change_password` is `true`, every other protected
endpoint returns `403`. Changing a password does not cancel access tokens issued earlier; they expire after 15 minutes
at most.

### Registration of children (`/api/v1/mentees`)

Only staff of an orphanage or boarding school can register children, and only in their own institution (FR-02).
`POST /mentees` is `multipart/form-data`:

| Field                      | Rules                                                                              |
| -------------------------- | ---------------------------------------------------------------------------------- |
| `first_name`, `last_name`  | 1–100 characters                                                                   |
| `patronymic`               | Optional                                                                           |
| `birth_date`               | The child must be from 10 to 17 years old                                          |
| `username`                 | 3–30 characters: Latin letters, digits, `.`, `-`, `_`; starts with a letter; unique |
| `email`, `phone`           | Optional; the email must be unique                                                 |
| `consent_given_by`         | Full name of the child's legal representative                                      |
| `consent_relationship`     | `INSTITUTION_HEAD` \| `PARENT` \| `GUARDIAN`                                       |
| `consent_date`             | Not in the future                                                                  |
| `consent_reference_number` | Number of the signed consent; required if there is no scan                         |
| `consent_scan`             | PDF, JPG or PNG up to 10 MB; required if there is no reference number              |

The account (role `MENTEE_MINOR`) is active at once. The response contains `temporary_password`, shown only once; it
must be replaced at the first sign-in. The child gets a new one from the staff.

- **Duplicates.** `409` if the username or email is taken, or if the institution already has a child with the same name
  and birth date. Children with different patronymics are not duplicates.
- **Access.** Staff of another institution get `404`, other roles `403`. Coordinators do not see children yet, because
  NGOs and institutions are not linked. The administrator sees only the account data in `GET /users/{user_id}`.
- **Audit log.** Registration, every opened profile or consent scan, suspension, reactivation and a new password are saved
  in the table `audit_log` with the user, the child and the time (NFR-02). The API cannot read, change or delete it.
- **Not collected:** IIN, health and family information.

Why consent is needed: the Law on Personal Data (No. 94-V, articles 7 and 8) requires the consent of the person or their
legal representative. The child's own consent is required when a mentor is assigned (Order No. 97, paragraph 17), so it
belongs to pairs. Checked on 27 December 2026; it is not legal advice.

### Registration of graduates (`/api/v1/graduates`)

Graduates of orphanages and boarding schools aged 18–23 register themselves and prove their stay in an institution:

```text
register → DRAFT → (documents, corrections) → submit → PENDING → APPROVED
                                                  ↑         ↓
                                                  └──── REJECTED (with a comment)
```

`POST /graduates/register` (JSON): `email`, `password`, `first_name`, `last_name`, optional `patronymic`, `birth_date`,
`phone`, `city`, `institution_name`, `graduation_year` and `personal_data_consent` (must be `true`; the time and the
version of the text are saved). Someone under 18 gets `422` and an explanation: only staff of the institution can
register them.

- **Documents.** At least one of `INSTITUTION_CERTIFICATE`, `GUARDIANSHIP_DOCUMENT` or `SCHOOL_LEAVING_CERTIFICATE`; PDF,
  JPG or PNG up to 10 MB, 10 files at most. IIN and identity documents are not collected. The list is a decision of this
  project, not a legal requirement.
- **Role.** `GRADUATE_CANDIDATE` until the approval, then `MENTEE_GRADUATE`. The new role is in the access token after the
  next sign-in; this service always reads the role from the database.
- **Decision.** `{"decision": "APPROVED"}` adds the graduate to the coordinator's NGO.
  `{"decision": "REJECTED", "comment": "..."}` needs a comment; the graduate can then correct the application and submit it
  again. Who decided and when is saved, but only for the last decision. `409` if the application is not `PENDING`.
- **Access.** Every coordinator sees `PENDING` and `REJECTED` applications. After the approval only coordinators of the
  graduate's NGO see them. Drafts are visible only to the graduate.

### POST /api/v1/mentors/me/documents

`multipart/form-data` with two fields:

- `document_type`: one of the types in the table below
- `file`: PDF, JPG or PNG, up to 10 MB. The type is checked from the file content, not the file name.

| `owner`     | Document types                                                                                                                                                                                   |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `APPLICANT` | `MENTORSHIP_APPLICATION`, `ID_DOCUMENT`, `HEALTH_CERTIFICATE`, `NARCOLOGY_CERTIFICATE`, `PSYCHIATRIC_CERTIFICATE`, `CRIMINAL_RECORD_CERTIFICATE`, `INCOME_CERTIFICATE`                          |
| `SPOUSE`    | `SPOUSE_CONSENT`, `SPOUSE_HEALTH_CERTIFICATE`, `SPOUSE_NARCOLOGY_CERTIFICATE`, `SPOUSE_PSYCHIATRIC_CERTIFICATE`, `SPOUSE_CRIMINAL_RECORD_CERTIFICATE` (only if the applicant is `MARRIED`) |

Returns `201` with the document metadata, including `owner`, which shows whether the document is about
the applicant or their spouse. Errors: `409` if the application has been submitted, `413` if the
file is too large, `415` if it is not a PDF/JPG/PNG, `422` for an empty file, an unknown type, or a
spouse document from an applicant who is not married, `503` if the document storage is not available.

Uploading a document never changes the application status.

`DELETE /api/v1/mentors/me/documents/{document_id}` deletes the file and its record from a draft (`204`).

### GET and PUT /api/v1/mentors/me

`GET` returns the applicant's profile, `status`, `documents` and `missing_documents`: the required types that
are not uploaded yet. Spouse types are listed only for married applicants.

`PUT` replaces the answers of a draft. The body is the same as for registration, without `email`, `password` and
`personal_data_consent`. If the applicant is no longer `MARRIED`, the spouse's documents are deleted, because they
are another person's sensitive data and are not needed any more.

### POST /api/v1/mentors/me/submit

No body. Changes the status from `DRAFT` to `PENDING` and saves the time. Errors: `422` with one error per missing
document, `409` if the application has already been submitted. The application is locked during changes and
submission, so it cannot be submitted twice or change halfway.

### Document storage and links

Files are stored through the `Storage` interface (`app/storage/base.py`). Docker Compose uses MinIO
(`MinioStorage`). `LocalStorage` is a private folder for running the API without MinIO; it has no links,
so the link endpoints return `501`.

- The bucket is created at startup and any public access policy is removed from it.
- Both link endpoints accept `?disposition=inline` (show the PDF, JPG or PNG in the browser) or
  `?disposition=attachment` (download it, the default). The choice is part of the signature.
- The link endpoints return `{"url": "...", "expires_in": 300}`. The API checks who is asking before it
  creates a link. The link itself works without signing in until it expires, so do not share or log it.
- The database stores only the storage key and the file's metadata.

The storage server is [Silo](https://github.com/pgsty/silo), a community-maintained open-source fork of
MinIO (AGPL-3.0), because the official `minio/minio` image is no longer published on Docker Hub. The service
uses the standard S3 API, so another S3-compatible server can be used by changing the settings.

In local development the service signs in with the storage's administrator keys. Before real use, create a
separate key limited to this bucket and turn on HTTPS.

### Legal basis of the document list

Paragraph 8 of the Rules approved by [Order No. 97 of 30 April 2024](https://zakon.uchet.kz/rus/docs/V2400034327)
(current edition: Order No. 97 of 30 April 2025, with paragraphs 5 and 8 amended by Order No. 117-НҚ of
5 May 2026; checked on 18 December 2026).

| Para. 8   | Requirement                                                                        | Document types                                                             |
| --------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| 1)        | Application to become a mentor (Annex 2)                                           | `MENTORSHIP_APPLICATION`                                                   |
| 2)        | Identity document                                                                  | `ID_DOCUMENT`                                                              |
| 3)        | Spouse's consent, if married                                                       | `SPOUSE_CONSENT`                                                           |
| 4)        | Health certificates of the applicant and, if married, the spouse; narcology and psychiatric records | `HEALTH_CERTIFICATE`, `NARCOLOGY_CERTIFICATE`, `PSYCHIATRIC_CERTIFICATE` and their `SPOUSE_` versions |
| 5)        | Criminal record certificate of the applicant and, if married, the spouse           | `CRIMINAL_RECORD_CERTIFICATE`, `SPOUSE_CRIMINAL_RECORD_CERTIFICATE`        |
| 6)        | Certificate of income that covers the subsistence minimum                          | `INCOME_CERTIFICATE`                                                       |

Known differences and open points:

- **Cohabitants are not covered.** Paragraph 8 also asks for health and criminal record certificates of
  other people living with the applicant. This is deliberately out of scope for now.
- **Spouse narcology and psychiatric records.** The Order does not say clearly whether they are required for
  the spouse. They are supported as a project decision.
- **Spouse's consent has an exception.** It is not required if the spouses have ended family relations or have
  lived apart for more than a year. The applicant states this with `separated_from_spouse`; the coordinator
  should check it. The spouse's certificates are still required.
- **Abandoned drafts.** They are not deleted automatically yet, although they can contain sensitive documents.
- **Training certificate.** It is required later, after the housing inspection (paragraphs 12–13), so it is not
  one of these document types.

### GET /api/v1/coordinator/mentor-applications

Optional query parameter `status` (`PENDING`, `APPROVED`, `REJECTED`, `SUSPENDED`). Returns all
submitted mentor applications (every coordinator sees every one), with the applicant's name, city,
meeting format, status, submission time and number of uploaded documents, the longest waiting first. Drafts are
never returned.

### POST /api/v1/coordinator/mentor-applications/{application_id}/decision

```json
{"decision": "REJECTED", "comment": "The income certificate is not readable"}
```

- `decision` is `APPROVED` or `REJECTED`. The `comment` (up to 1,000 characters) is required for both (FR-04), and
  the applicant sees it.
- Approval changes the role to `MENTOR` at once; no separate activation is needed. The mentor does not join an NGO.
- An application without all required documents cannot be approved (`422`).
- Only a `PENDING` application can be decided (`409` otherwise), so only one of two coordinators can decide.
- The coordinator, the time and the comment of the last decision are saved in the application.

### Error format

```json
{"detail": "Validation failed", "errors": [{"field": "birth_date", "message": "Mentors must be at least 18 years old"}]}
```

Other errors use `{"detail": "<message>"}` with the status codes `401` (not signed in or invalid token),
`403` (role or organisation not allowed), `404`, `409`, `413`, `415` and `503` (document storage not available).

## Access control

- The role is always read from the database, not from the token.
- Mentor applicants and mentors can read only their own account and application.
- Mentor applicants cannot read mentee accounts or call coordinator endpoints (`403`).
- Mentors do not belong to an organisation: every coordinator can see every mentor applicant and application.
- Coordinators see other users (for example mentees) only within their own organisation (FR-18).
- Only the system administrator can manage organisations, coordinators and orphanage staff. Administrators cannot be created or
  changed through the API.
- Asking for another user's ID as an applicant returns `403` whether or not the user exists.

## Not implemented yet

- Adding more administrators
- Correcting a child's data after registration, and moving a child who turns 18 to the graduate role
- Consents and the agreement needed for a minor's pair (FR-13); pairs do not exist yet
- Moving a user to another organisation, and editing organisations
- Deleting accounts whose email was never confirmed
- Sign-in throttling / account lockout (NFR-01)
- Refresh tokens
- Notifications about decisions on applications (FR-12), and suspending an approved mentor
- Audit log of views of mentors' documents and of administrator actions (NFR-02, FR-19), and a way to read the log
