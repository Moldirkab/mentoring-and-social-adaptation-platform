# Web Prototype — Developer Guide

This folder contains the editable frontend source code of Guiding Star, built with **React, TypeScript, and Vite**.

The application uses a mock API and sample data to demonstrate the main workflows before backend integration.

## Requirements

- Node.js 20.19 or newer
- npm

## Installation and Running

From the repository root:

```bash
cd prototype/web
npm install
npm run dev
```

Open the local address displayed in the terminal (usually `http://localhost:5173`).

## Available Commands

| Command              | Description              |
| -------------------- | ------------------------ |
| `npm run dev`        | Start development server |
| `npm run build`      | Build production version |
| `npm run preview`    | Preview production build |
| `npm test`           | Run automated tests      |
| `npm run check:i18n` | Check translations       |
| `npm run check`      | Run all project checks   |

## Demo Accounts

Password: `prince2026`

| Role        | Email             |
| ----------- | ----------------- |
| Mentee      | `erlan@demo.kz`   |
| Mentor      | `daniyar@demo.kz` |
| Coordinator | `aigerim@demo.kz` |

Demo data can be reset through **Profile → Prototype settings**.

## Project Structure

- `src/api/` — mock API, sample data, and matching logic.
- `src/components/` — reusable UI components.
- `src/pages/` — application pages.
- `src/i18n/` and `src/locales/` — language support and translations.
- `src/state/` — application state management.
- `src/styles/` — global styles.
- `tests/` — automated tests.

## Technical Notes

- Uses React Router for client-side navigation.
- Supports Russian, Kazakh, and English.
- Uses browser `localStorage` for demo data.
- Does not connect to a real backend or database.
- The production build is generated in `dist/`.

For instructions on running the ready-to-use static version, see [`../README.md`](../README.md).
