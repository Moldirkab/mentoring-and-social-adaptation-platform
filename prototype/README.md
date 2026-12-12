# Guiding Star — Interactive Prototype

Interactive frontend prototype of the diploma project **"Development of a mentoring and social adaptation platform for children from orphanages and graduates of boarding schools."**

This folder contains a ready-to-run static build. No Node.js, npm, or internet connection is required.

## Contents

- `index.html` — application entry point.
- `app.js` — application logic, demo data, and translations.
- `styles.css` — application styles.
- `fonts/` — local font files.
- `favicon.svg` — browser icon.
- `web/` — editable React + TypeScript source code.

Keep all static files together.

## How to Run

**Option 1: Open directly**

Open `index.html` in your browser.

**Option 2: Use a local server**

Open a terminal in this folder and run:

```bash
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.

Press `Ctrl+C` to stop the server.

## Demo Accounts

Password for all accounts: **`prince2026`**

| Role        | Email             |
| ----------- | ----------------- |
| Mentee      | `erlan@demo.kz`   |
| Mentor      | `daniyar@demo.kz` |
| Coordinator | `aigerim@demo.kz` |

## Main Features

- Mentor registration and application approval.
- Mentor recommendations and matching.
- Mentoring pair management.
- Goals, lessons, and progress tracking.
- Meetings and chat.
- Problem reporting and notifications.
- Russian, Kazakh, and English interfaces.

## Prototype Limitations

This is a frontend-only prototype. It uses sample data stored in browser `localStorage`. Authentication, matching, chat, and notifications are simulated. There is no real backend, database, or communication between devices.

Use **Reset demo data** in the application to restore the initial sample data.

## Editable Source

The React source code and development instructions are available in [`web/README.md`](web/README.md).

**Project status:** Interactive frontend prototype.
