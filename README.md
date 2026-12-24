# CampusPilot

[![CI](https://github.com/lekhanpro/CampusPilot/actions/workflows/ci.yml/badge.svg)](https://github.com/lekhanpro/CampusPilot/actions/workflows/ci.yml)
[![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Firebase](https://img.shields.io/badge/Firebase-Auth%20%2B%20Firestore-FFCA28?logo=firebase&logoColor=black)](https://firebase.google.com)
[![PWA](https://img.shields.io/badge/PWA-Installable-5A0FC8)](https://web.dev/progressive-web-apps/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)

CampusPilot is an offline-first student productivity web app/PWA. It combines timetable, calendar, assignments, attendance, notes, Pomodoro, exams, analytics, and Groq-powered AI planning in one polished workspace.

> GitHub description: **Offline-first student productivity super app (PWA) with timetable, assignments, attendance, notes, Pomodoro, analytics, Firebase sync, and Groq AI planning.**

- Live app: [campuspilot-weld.vercel.app](https://campuspilot-weld.vercel.app)
- GitHub Pages: [lekhanpro.github.io/CampusPilot](https://lekhanpro.github.io/CampusPilot/)
- Tech stack: Next.js App Router, TypeScript, Tailwind, Dexie, Firebase, Groq, Zustand, React Query, Recharts, Zod

## Product Overview

CampusPilot is designed for real semester workflow:
- Plan classes and weekly schedule
- Track assignments and due dates
- Monitor attendance risk against threshold
- Keep subject notes searchable
- Run Pomodoro sessions with persisted state
- Track exam countdowns and prep status
- Generate practical study/day plans via Groq
- Work offline-first with optional cloud sync

## Screenshots

With the demo data from `firebase/demo/`:

![Dashboard with today's classes, deadlines, attendance and exam countdowns](docs/screenshots/dashboard.png)

<img src="docs/screenshots/calendar-mobile.png" alt="Month calendar at phone width" width="320" />

## Core Features

- Guest mode with full local/offline usage
- Firebase email/password auth for signed-in mode
- Dexie + IndexedDB primary datastore
- Sync queue with last-write-wins (`updated_at`) conflict strategy and soft deletes
- Installable PWA; every page opens offline after the first visit to a production build
- Dashboard, timetable, calendar, assignments, attendance, notes, Pomodoro, exams, analytics, settings
- AI planner that turns your timetable, deadlines, exams and attendance into a study or day plan

## Architecture

```text
app/                Routes, layouts, API handlers
components/         UI primitives + feature/layout components
hooks/              Auth, sync, local data hooks, Pomodoro store
services/           Local store, sync manager, Firebase clients
db/                 Dexie schema and local tables
lib/                Validation, analytics, scheduling, utilities
firebase/           Firestore rules + indexes
types/              Shared TypeScript contracts
scripts/            Generates the demo data in firebase/demo
tests/              Vitest unit and API route tests
```

### Offline-first + Sync Flow

1. CRUD writes happen locally in IndexedDB. Guest data stays in the browser.
2. Signing in moves the guest data into the account; from then on a queue records each `upsert`/`delete`.
3. While online and signed in, the queue is pushed to `/api/sync/push` every 30 seconds and when the tab becomes visible.
   The server verifies the Firebase token, validates each row, and rejects rows owned by someone else.
4. Newer remote changes are pulled from `/api/sync/pull`, and once a day everything is.
5. Conflicts resolve with last-write-wins by `updated_at`, on the server and in the browser.

## AI Planner

Groq is called server-side only:
- `POST /api/ai/study-plan`
- `POST /api/ai/daily-plan`

Both routes validate the input, send the model the JSON schema it has to follow, and validate the answer before returning it. A model answer that does not fit is retried once.

- Subject names, open assignments, exams, timetable and attendance totals are sent to Groq. Saved notes, teacher names and account ids are not.
- The planner is open to guests, so each client is limited to 10 requests per 10 minutes. The counter lives in the memory of one server instance; it slows abuse down but is not a global quota.

## Local Setup

### 1. Install dependencies

Node.js 22 or newer is required.

```bash
npm ci
```

### 2. Configure env

```bash
cp .env.example .env.local
```

The app runs without any of them: guest mode, all local features and the offline cache need no
backend. Add the groups you want to use:

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Firebase web config, needed for sign-in |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Firebase auth domain |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Firebase project id |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Firebase storage bucket |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Firebase sender id |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Firebase app id |
| `NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID` | Optional analytics id |
| `FIREBASE_PROJECT_ID` | Firebase Admin SDK project id, needed for cloud sync |
| `FIREBASE_CLIENT_EMAIL` | Firebase Admin service account email |
| `FIREBASE_PRIVATE_KEY` | Firebase Admin private key |
| `GROQ_API_KEY` | Groq API key, needed for the AI planner |
| `GROQ_MODEL` | Groq model name, `openai/gpt-oss-120b` by default |

### 3. Run app

```bash
npm run dev
```

### 4. Optional demo artifacts

```bash
npm run seed:demo
```

Rewrites the JSON files in `firebase/demo/` with dates around today. It does not touch Firebase or
the app; importing the data is up to you.

## Firebase Setup

1. Create Firebase project.
2. Enable **Authentication** and turn on **Email/Password** sign-in.
3. Add your deployment domain in **Authentication > Settings > Authorized domains**.
4. Create Firestore database.
5. Deploy rules/indexes:

```bash
firebase deploy --only firestore:rules
firebase deploy --only firestore:indexes
```

Files used:
- `firebase/firestore.rules`
- `firebase/firestore.indexes.json`

## GitHub Pages

A project site is provided from `docs/` and deployed via `.github/workflows/pages.yml`.

Expected URL:
- `https://lekhanpro.github.io/CampusPilot/`

If this is your first Pages deploy, open repository settings and set:
- **Settings > Pages > Build and deployment > Source = GitHub Actions**

## Deployment (Vercel)

1. Push to GitHub.
2. Import repo in Vercel.
3. Add the env vars you use from `.env.example` in Vercel Project Settings.
4. Deploy.

CLI option:

```bash
vercel
vercel --prod
```

## Quality Gates

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

The tests need no network, Firebase project or API key. A GitHub Actions workflow runs the same
checks on pushes to `master` and on pull requests.

## Repository Standards

- Contribution guide: [CONTRIBUTING.md](./CONTRIBUTING.md)
- Security policy: [SECURITY.md](./SECURITY.md)
- Code of conduct: [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md)
- Changelog: [CHANGELOG.md](./CHANGELOG.md)

## Roadmap

- Push notifications for deadlines and sessions
- Rich-text notes editor
- Improved analytics insights and trend forecasting
- Calendar integrations
- Team/class sharing modes

## License

Licensed under the [MIT License](./LICENSE).
