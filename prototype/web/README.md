# Web Prototype — Developer Guide

This folder contains the editable React source code of the Guiding Star prototype.

## Requirements

- Node.js 20.19 or newer
- npm

## Installation

From the project root, navigate to this folder:

```bash
cd prototype/web
```

Install dependencies:

```bash
npm install
```

## Run the Development Server

```bash
npm run dev
```

Open the local URL displayed in the terminal (usually http://localhost:5173).

## Available Commands

| Command           | Description                                            |
| ----------------- | ------------------------------------------------------ |
| `npm run dev`     | Start the development server                           |
| `npm run build`   | Type-check and build the application                   |
| `npm run preview` | Preview the production build                           |
| `npm test`        | Run tests                                              |
| `npm run check`   | Run all checks, including tests and translation checks |

## Demo Accounts

All accounts use the password: `prince2026`.

| Role        | Email           |
| ----------- | --------------- |
| Mentee      | erlan@demo.kz   |
| Mentor      | daniyar@demo.kz |
| Coordinator | aigerim@demo.kz |

## Project Structure

```text
src/
├── api/          # Mock API, sample data and matching
├── components/   # Reusable UI components
├── i18n/         # Internationalization logic
├── locales/      # Russian, Kazakh and English translations
├── pages/        # Application pages
├── state/        # Application state management
└── styles/       # Global styles

tests/            # Unit and UI tests
public/           # Static assets
```

## Important Notes

- The prototype uses mock data stored in browser `localStorage`.
- No real backend, authentication server or external messaging service is connected.
- Demo data can be reset through **Profile → Prototype settings**.

See the main [`prototype/README.md`](../README.md) for instructions on running the ready-to-use prototype without installing dependencies.
