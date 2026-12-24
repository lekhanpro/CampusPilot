# Changelog

All notable changes to this project are documented in this file.

## [Unreleased]

### Added
- Professional GitHub repository standards and templates
- CI workflow for typecheck, lint, tests, and build
- Unit and API route tests, and a committed lockfile
- Readable plan view, plan deletion, and a per-client rate limit in the AI planner
- Phone navigation to every page, and security headers

### Changed
- README restructured for production and contributor onboarding
- Next.js 16, Tailwind CSS 4, Zod 4, Recharts 3, Firebase 13, TypeScript 6; Node.js 22 or newer is required
- Default Groq model is `openai/gpt-oss-120b`, because Groq shut down `llama-3.3-70b-versatile`
- Attendance is measured against each subject's own target; the setting is the default for new subjects

### Fixed
- One account could overwrite another account's synced rows
- Sync replaced newer local edits, skipped remote changes, and ignored the "disabled" setting
- Guest data was not moved into the account on sign-in
- The Pomodoro timer stopped on other pages and restarted after a pause
- Focus time and calendar dates were a day off in some time zones
- Most pages did not open offline
- Hydration errors in dark mode

### Removed
- The notifications setting, which did nothing, and the unused `NEXT_PUBLIC_APP_URL` variable

## [1.0.0] - 2026-03-12

### Added
- Initial production-ready CampusPilot release
- Offline-first architecture with optional Firebase sync
- Groq-powered AI planner routes
