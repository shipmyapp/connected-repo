# Changelog

All notable changes to this package are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- Its own production image (`Dockerfile`, nginx proxying only `/api/auth/` and `/api/super-admin/`, 404 for the rest of `/api/`, never framed or indexed).
- Users: an App column and filter (Everyone, Not installed, Tried, Installed) and a person's devices (installed, probably uninstalled, tried with the reason given, push, first and last seen).

- Users: a "Deletion" column ("Scheduled · <date>") with Keep and Delete now for an account that asked, each with a reason in the audit trail.

- Keep and Delete now ask "Discard what you typed?" before a stray close drops a typed reason (ui-mui `AppDialog`).

- The superadmin console: Google sign-in through the app's Better Auth, an allowlist gate (`/denied`), Teams with members, Users with "Sign out everywhere", Feature flags and the Audit trail; served on http://localhost:5175 in development.
- Private app subdomain card on the team page.
- Unit tests: vitest with jsdom (`test:run`), starting with the sign-in page.

### Fixed

- Sign-in says so when Google sign-in could not start, instead of only giving the button back (from MyPropInfo 1ece99fe).

### Changed
- The Users, Teams, team members and Audit tables use ui-mui `table/DataTable` (MUI X Data Grid) in place of Material React Table: search, filter, CSV download, and rows that grow to fit their chips and buttons.

- Vite 8, react-router 8.
- zod runs jitless (`src/zod-jitless.ts`); nginx resolves the backend per request.

### Security

- No source maps are built or served.
