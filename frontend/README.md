# Web Client

The frontend of the platform, built with **React, TypeScript and Vite**. It works with the real backend services.
The earlier clickable prototype with sample data is a separate application in [`prototype/`](../prototype/).

**Implemented so far:** sign-in for every role (`/login`), mentor registration (`/apply`), graduate registration
(`/graduates`), the administrator pages for
organisations and coordinators (`/admin/...`), the coordinator's decisions on applications (`/applications`) and the registration of children by staff of their institution
(`/children`), in Russian, Kazakh and English.

## Running

Requirements: Node.js 20.19 or newer, and the running
[Identity & Vetting service](../services/identity-vetting/README.md#running-the-service).

```bash
cd frontend
npm install
npm run dev
```

Open <http://localhost:3000>. Use only fake data.

| Application                 | Address                 |
| --------------------------- | ----------------------- |
| Frontend                    | <http://localhost:3000> |
| Prototype                   | <http://localhost:5173> |
| Identity & Vetting service  | <http://localhost:8000> |

The browser calls the service directly. The service allows this through its `CORS_ORIGINS` setting, so the frontend
always uses port 3000 and does not start if the port is busy. If the service has another address, copy
`.env.example` to `.env` and change `VITE_API_URL`.

## Commands

| Command              | Description                                |
| -------------------- | ------------------------------------------ |
| `npm run dev`        | Start the development server               |
| `npm run build`      | Build the production version in `dist/`    |
| `npm run preview`    | Show the production build                  |
| `npm test`           | Run the tests                              |
| `npm run check:i18n` | Check the translations                     |
| `npm run check`      | Run all checks                             |

## Sign-in

All roles sign in on `/login` with an email, or with a username if the account has one. A user with a temporary password
must first set their own on `/set-password`; administrators need at least 12 characters. Then mentor applicants go to
`/apply`, the administrator to `/admin/organisations`, coordinators to `/applications`, orphanage and boarding school staff to `/children`, and other roles go to
`/home`, a welcome page until their own pages are built.

Graduates go to `/graduates`, before and after their approval.

Mentors and graduates who register themselves must first confirm their email: the link in the email opens
`/verify-email#<token>`. Until then the sign-in offers to send the email again. "Forgot your password?" opens
`/forgot-password`, and the link in that email opens `/reset-password#<token>`. The pages need migration `0010` of the
service. In development the emails are in Mailpit: <http://localhost:8025>.

The role is read from the access token and only decides which page is shown. The service checks the role on every request.
A suspended account gets the same message as a wrong password, because the service does not reveal which accounts exist.

## Administrator pages

- `/admin/organisations` — list, search and add NGOs, orphanages and boarding schools; add a coordinator to an NGO, or a staff
  member to an institution
- `/admin/coordinators` — list, search and add coordinators; suspend, reactivate, or send a new invitation
- `/admin/staff` — the same for staff of orphanages and boarding schools

A new coordinator or staff member receives an email with a link to `/invitation#<token>`, chooses a password there and is signed in.
The link works once within 72 hours; "New invitation" sends another one.
The page never shows the link to the administrator. If the email could not be sent, it says so. In development the
emails are in Mailpit: <http://localhost:8025>. Editing and
deactivating organisations, and editing accounts, need new backend endpoints and are not available yet.

## Applications

Coordinators use `/applications` to review submitted applications of mentors and graduates. The list opens on the ones
under review, the longest waiting first, with filters by status and city. An application shows the answers, the
documents (opened or downloaded through a temporary link) and the last decision.

- Every coordinator can decide on every application. If two decide at the same time, only the first decision counts.
- A comment is required, except for the approval of a graduate. The applicant sees it.
- Approval activates the account at once: a mentor gets the mentor role, a graduate becomes a mentee of the coordinator's NGO.
- After a rejection the applicant can correct the application and submit it again.

No emails are sent about decisions yet. The page needs the `/coordinator` endpoints of the service, including migration
`0008`.

## Children

Staff of an orphanage or boarding school use `/children` to register children aged 10-17 of their own institution,
open a profile, suspend or reactivate an account, and give a new temporary password. Children cannot register themselves.

The form needs the consent of the child's legal representative: the document number, a scan (PDF, JPG or PNG), or both.
The service sets the role and the institution. The child signs in with the username and the temporary password, and must
then set their own. The list has only names and account data; a profile is loaded only when it is opened, because the
service records every view. The page needs the `/mentees` endpoints of the service.

## Mentor registration

The form has five steps. "Next" on step 3 creates the account with a draft application. The applicant then confirms the
email and signs in, because documents can be uploaded only after sign-in. The last step submits the draft for review. Applicants can sign in on the same page to
continue a draft or see the status. After a rejection the page shows the coordinator's comment, and the applicant can
correct the application and submit it again. If the service is not running, the page shows an error.

The access token is kept only in memory, so reloading the page signs the user out. Answers and documents are never
saved in the browser.

Each document needs one file. It is uploaded right after it is chosen. "Replace" deletes the old file only after the new
one is saved. "View" opens a new tab and "Download" saves the file; both use a temporary link that the service creates
only for the owner of the document.

## Graduate registration

Graduates of orphanages and boarding schools aged 18-23 register themselves on `/graduates` in four steps: about you,
account, documents, review. Step 2 creates the account with a draft application; the graduate then
confirms the email and signs in. At least one document is needed; each
type can have several files, up to 10 in total. After a rejection the page shows the coordinator's comment, and the
graduate can correct the application and submit it again. The page needs the `/graduates` endpoints of the service.

The consent text `graduate.consentText` belongs to `CONSENT_VERSION` in `app/routers/graduates.py` of the service.
Change both together.

## Structure

- `src/api/` — `client.ts` sends requests and keeps the session; the other files contain endpoints and types
- `src/pages/` — pages
- `src/components/` — shared components; `routes.tsx` protects pages; `apply/` contains the registration steps, `admin/` the administrator dialogs, `children/` the child registration and profile,
  `graduate/` the graduate registration, `coordinator/` the decision on applications
- `src/i18n/`, `src/locales/` — language support and translations
- `src/styles/` — global styles
- `tests/` — tests
