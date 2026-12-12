# Web prototype

Interactive frontend prototype of the mentoring and social adaptation platform. It covers the main workflows of the three roles from [docs/REQUIREMENTS.md](../../docs/Requirements.md) and runs entirely in the browser on a mock API, so it can be shown before the backend exists.

> **Status: prototype.** All data is sample data kept in the browser's `localStorage`. Nothing is sent to a server, no emails are sent and no files are uploaded. Every place that needs the backend is marked in the UI with a "Needs the backend" note and listed [below](#what-needs-the-backend).

## Run it

Requires Node.js 20.19 or newer.

```bash
cd prototype/web
npm install
npm run dev          # http://localhost:5173
```

| Command | What it does |
|---|---|
| `npm run dev` | Development server with hot reload |
| `npm run build` | Type check and production build into `dist/` |
| `npm run preview` | Serve the production build |
| `npm test` | Unit and UI tests (Vitest + Testing Library, jsdom) |
| `npm run check:i18n` | Checks that `ru`, `kk` and `en` have the same keys and placeholders, and that every key used in the code exists |
| `npm run check` | All of the above |

The app uses client-side routing (`BrowserRouter`). A static host must serve `index.html` for unknown paths.

### Demo accounts

Password for all accounts: `prince2026`. The sign-in page has "Fill in" buttons.

| Role | Email | Starting point |
|---|---|---|
| Mentee (19) | `erlan@demo.kz` | Has a mentor, a meeting waiting for confirmation, goals and lessons |
| Mentor | `daniyar@demo.kz` | Has a mentee, a past meeting that needs an outcome |
| Coordinator | `aigerim@demo.kz` | Pending applications, an inactive pair, an open report, three mentees without a mentor |

"Profile → Prototype settings" can switch on simulated network errors (to show error states) and reset the demo data.

## Why React + Vite

The repository had no application code yet (`prototype/`, `src/` and `tests/` were empty), so there was no framework to extend. The architecture documents name a React single-page client as the proposed frontend ([SYSTEM_ARCHITECTURE.md](../../docs/SYSTEM_ARCHITECTURE.md)), so the prototype uses **React 19 + TypeScript + Vite**: a light setup with fast builds, and the components can move into the final client. The backend choice (NestJS or FastAPI) is still open, so the UI talks only to the `MockApi` class in `src/api/`; a REST client with the same methods replaces it later without touching the pages.

Dependencies are kept small: `react`, `react-router-dom`, and self-hosted fonts (`@fontsource/nunito`, `@fontsource/cormorant-garamond`, both with Kazakh Cyrillic glyphs). Translation is a small in-house module instead of a library.

## What is implemented

| Section | Role | Workflow | Requirements |
|---|---|---|---|
| Sign in / Register | All | Validated sign-in, demo accounts, self-registration that rejects under-18s with an explanation | FR-01, FR-02 |
| Mentor application (`/apply`) | Public | Three-step form: personal data, formats, interests, weekly availability grid, motivation, certificate (type and size checked), consents, review, submit | FR-03 |
| Home | Each role | Mentee/mentor: partner, next meeting, items waiting for them, progress. Coordinator: KPIs, items needing attention, mentees waiting for a mentor | FR-10, FR-11 |
| Chat | Mentee, mentor | Messages of the active pair, "coordinator can see this chat" notice, warning on phone numbers, handles and links, "Report a problem" | FR-07, FR-08, FR-25, FR-27 |
| Meetings | Mentee, mentor | Propose (date, time, duration, format, place or https link), confirm or decline, cancel with confirmation, mentor records outcome and concern, mentee rates 1–5 | FR-09, FR-29, FR-30, FR-31 |
| Goals & skills | Mentee (edit), mentor (read) | Add, edit, complete, delete goals; filter and sort; four life-skills tracks with lessons and progress | FR-10 |
| Mentor applications | Coordinator | Search, status tabs, sort; review dialog; approve or reject with a required comment; approved mentors join the catalogue | FR-04 |
| Matching | Coordinator | Pick a mentee, adjustable criterion weights (saved per organisation), top 5 mentors with per-criterion scores, create pair after confirmation; mentor catalogue with filters | FR-05, FR-06, FR-21, FR-23, FR-24, FR-37 |
| Pairs | Coordinator | Search, filter, sort; last contact and 14-day inactivity highlight; pause, resume, end (with reason); view chat and hide messages | FR-06, FR-11, FR-26 |
| Reports | Coordinator | Open/resolved tabs, status change with notes (required when resolving), history | FR-08, FR-26 |
| Notifications | All | List with unread state, header counter, mark one or all as read, safety label, links to the related page | FR-12, FR-32 |
| Profile | All | Edit name, city, interests, about; interface language; email preference (safety notifications cannot be turned off) | FR-12, FR-15 |

Every list has loading, empty and error states; every write shows a success or error message; destructive actions ask for confirmation.

## Languages

Russian (default), Kazakh and English.

- Dictionaries: `src/locales/ru.json`, `kk.json`, `en.json`, flat keys such as `"nav.home"`. `ru.json` is the reference; `MessageKey` is derived from it, so TypeScript rejects unknown keys.
- Messages support `{name}` placeholders and ICU-style plurals, e.g. `{count, plural, one {# день} few {# дня} many {# дней} other {# дня}}`. Plural categories come from `Intl.PluralRules`.
- The header switcher shows `RU` / `KZ` / `EN` and opens a menu with "Русский", "Қазақша", "English". It works with keyboard (arrows, Home/End, Escape).
- Language choice order: saved choice → browser language if supported → Russian. The choice is saved in `localStorage` (`msap.lang`) and in the signed-in user's profile; on sign-in, the profile's language wins.
- Switching language re-renders in place: no reload, form input and the current step are kept.
- Dates, times, numbers, percentages and relative times use `Intl` for the active locale. Some Chromium builds ship without Kazakh date data and silently fall back to English, so `src/i18n/kazakhDates.ts` formats Kazakh dates itself when that happens.
- User content (names, messages, goals, notes, application texts) is never translated.
- `npm run check:i18n` (also a Vitest test) fails on missing or extra keys, empty values, placeholder mismatches, and keys used in the code (including keys built from enums such as `interest.${id}`) that are missing from the dictionaries. Current result: 496 keys in each language.

## Visual style and motion

Midnight-blue sky background, lavender planets, cream content cards, golden primary actions and soft teal accents, following the supplied Little Prince references. The illustrations (prince on a planet, rose under a glass dome, fox, small planets) are original inline SVGs in `src/components/Illustrations.tsx`; the sky (`Starfield.tsx`) is pure CSS.

Motion is limited to the background: stars twinkle, dust drifts slowly, illustrations float slightly, buttons lift on hover and press, modals fade in. The sky ignores the pointer and is hidden from screen readers. Under `prefers-reduced-motion: reduce` all animation and transitions stop; under `forced-colors` the sky is hidden.

## Accessibility

Skip link, landmarks, one `h1` per page with focus moved to it after navigation, labelled form fields with errors linked by `aria-describedby`, focus trap and Escape in dialogs, roving keyboard focus in tabs, visible focus rings, 44 px touch targets, toasts in an `aria-live` region, `lang` attribute updated with the language. Layouts were checked at 1280 px and 390 px in all three languages with no horizontal overflow or clipped labels.

## Higgsfield connector

The connected Higgsfield account was inspected through its tools. It exposes only: listing and selecting workspaces, reading the credit balance, browsing the model catalogue, listing existing generations, and importing a Claude Motion MP4 from a URL. It **cannot generate images or video** and has no upload API. The workspace has no existing generations. So no Higgsfield assets are used, the illustrations are SVG drawn for this project, and the app has no dependency on Higgsfield. If generated loops are wanted later, they can be created in Higgsfield's own interface and added as static files in `public/`, with the CSS sky kept as the fallback.

## What needs the backend

| Area | Prototype behaviour | Real implementation |
|---|---|---|
| Authentication | Demo accounts, password checked in the browser, session id in `localStorage` | Server sessions or tokens, password hashing, email verification and password reset (FR-01, FR-14) |
| Registration | Validates and explains; no account is created | Account creation, verification email, coordinator registration of minors with guardian consent (FR-02, FR-13) |
| Data storage | `MockApi` keeps everything in `localStorage` per browser | REST API and PostgreSQL; organisation and pair isolation checked on the server (FR-17, FR-18) |
| Certificate upload | Only the file name is stored | Upload to private object storage, viewing by the coordinator (FR-03, NFR-16) |
| Chat | Messages appear after sending or refresh | WebSocket delivery (FR-07) |
| Notifications | In-app list only | Email over SMTP, 24-hour meeting reminders, escalation of unacknowledged safety alerts (FR-09, FR-12, FR-33) |
| Matching | Weighted score in the browser (`src/api/matching.ts`) | Same algorithm on the server; optional AI ranking with the safeguards in FR-35–FR-42 |
| Audit log, admin role, 2FA | Not implemented | NFR-02, FR-19, FR-20 |

To connect a backend, implement the methods of `MockApi` (`src/api/mockApi.ts`) as HTTP calls and provide that object to `AppStateProvider`. The method names and the types in `src/api/types.ts` follow [DATABASE_DESIGN.md](../../docs/DATABASE_DESIGN.md).

## Structure

```
prototype/web/
├── index.html
├── package.json
├── scripts/              # translation checks
├── public/favicon.svg
├── src/
│   ├── api/              # types, mock API, sample data, matching algorithm
│   ├── components/       # layout, language switcher, dialogs, form fields, illustrations, sky
│   ├── i18n/             # provider, message formatter, labels, Kazakh date fallback
│   ├── locales/          # ru.json, kk.json, en.json
│   ├── pages/            # one file per section
│   ├── state/            # API, session, toasts, data loading hooks
│   └── styles/global.css # theme tokens and all styles
└── tests/                # Vitest suites
```

## Known limitations

- One mentor can have up to two pairs, but the mentor screens show the newest active pair only.
- There is no administrator role in the prototype.
- The production bundle is about 480 kB (140 kB gzipped) in a single chunk; route-level code splitting can be added when the app grows.
