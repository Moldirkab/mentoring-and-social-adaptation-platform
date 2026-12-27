# Web Client

The frontend of the platform, built with **React, TypeScript and Vite**. It works with the real backend services.
The earlier clickable prototype with sample data is a separate application in [`prototype/`](../prototype/).

**Implemented so far:** mentor registration (`/apply`) in Russian, Kazakh and English.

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

## Mentor registration

The form has five steps. "Next" on step 3 creates the account with a draft application, because documents can be
uploaded only after sign-in. The last step submits the draft for review. Applicants can sign in on the same page to
continue a draft or see the status. If the service is not running, the page shows an error.

The access token is kept only in memory, so reloading the page signs the applicant out. Answers and documents are never
saved in the browser.

Each document needs one file. It is uploaded right after it is chosen. "Replace" deletes the old file only after the new
one is saved. "View" opens a new tab and "Download" saves the file; both use a temporary link that the service creates
only for the owner of the document.

## Structure

- `src/api/` — client of the Identity & Vetting service and its types
- `src/pages/` — pages
- `src/components/` — shared components; `apply/` contains the registration steps
- `src/i18n/`, `src/locales/` — language support and translations
- `src/styles/` — global styles
- `tests/` — tests
