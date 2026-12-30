# Changelog

All notable changes to this package are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added
- "Get notified" on the journal list: offers the next way you lack, push on this device (the push ask of the ladder, ADR-043) or else email.
- `/profile/notifications`: what reaches you (a teammate's entry, your reminder), in the app, as a push and by email; online only, and says so offline. The profile's Notifications card gains one Email switch, a link to that page and your other devices with their push state (`devices.list`).
- The sign-in page has an email and password form (sign in, create an account, forgot password); `/auth/reset-password` and `/auth/verified` land the emailed links. `ReauthDialog` takes the password and carries on in place.
- The installed app on an Apple device says on the sign-in page that it keeps its own sign-in (`getDeviceEnv().keepsOwnSignIn`).
- "Your account deletion was cancelled" once after a sign-in that cancelled it (`utils/deletion_cancelled.ts`, `authLoader`).
- `lib/app-update`: update checks every 30 minutes, on return and on reconnecting; a downloaded version goes in on its own when nothing is in hand (`isMidTask`: dialogs and drawers, typed fields, the team-switch gate, DataWorker cycles and uploads), at most once per two minutes; stale chunks (`vite:preloadError`) and a 426 `UPDATE_REQUIRED` take the new version (root ADR-056).
- Every user-app request sends `x-app-build` (`APP_BUILT_AT`, the build's time); a 426 seen in the DataWorker reaches the page over a BroadcastChannel and stops the worker's sync and uploads until the reload.
- `UpdateBanner` (a strip in its own row at the top; `--app-top-inset` moves the app bars, offline banner, progress bar and full-height layouts down), `UpdateRequiredScreen`, and `RecoveryActions` (Try again, Reset app) on the route error screen and the top-level error boundary.
- `public/reset.html` + `reset.js` at `/reset`: unregisters the service workers and empties Cache Storage, keeping IndexedDB, OPFS, localStorage and cookies; served by nginx with `no-store`, never precached or served by the service worker.
- Sign-out in one tab signs out every tab (BroadcastChannel `app-session`).
- `index.html` paints a brandless background and a loading line before the app starts (system dark mode, reduced motion).
- An upload that spends its last try is reported to Sentry with its step, HTTP status, part, type and size (never the file name).
- The team, invite and journal-delete dialogs use ui-mui `AppDialog`: a close button, Back, and, with typed text, "Discard what you typed?" before the close button, a tap outside, Escape or Back drops it.
- Pull to refresh in the installed app (`AppPullToRefresh`, ADR-F18): a forced DataWorker sync and the screen's queries, never a reload; only at the top of the page and never from a dialog, a drawer or a sideways swipe.
- A focused field scrolls above a phone keyboard (`useFocusedFieldVisible`); the shell stays still.
- The install offer also holds back on the consent, deletion-pending and Terms pages and while a dialog or drawer is open (`install-quiet.ts`).
- Right after notifications are allowed in a browser where the app installs, one toast confirms it with Install (`offerInstallAfterGrant`), in place of the plain confirmation; it counts as the visit's install offer.

### Changed
- The dashboard opens with the number of entries, the latest three and "New entry", in place of the gradient welcome card, the "account is now active" message and links already in the navigation.
- On a phone the team's member list shows its menu (it was cut off, so a role could not be changed or a member removed), and "Team settings" is no longer cut off on the profile.
- Every page has one `h1`; small and faint words, unnamed icon buttons, small tap targets and `transition: all` are gone from the screens `yarn check:design` reads. The sign-in page no longer promises a search the app does not have.
- The journal table view uses ui-mui `table/DataTable` (MUI X Data Grid) in place of Material React Table.
- Words follow `docs/design/voice.md`: toasts and errors in the journal, team, member, branding and connected-app screens say what happened and what to do, a failed call shows the shared `describeError` text instead of the server's message, and "workspace" reads "team".
- Colours and shadows come from the theme (`yarn lint:design`); the dashboard header follows the team's primary colour instead of a fixed purple.
- The sign-in page takes its colours from the theme and says what failed and what to do (`modules/auth/auth.copy.ts`, docs/design/voice.md); the time zone change is one toast.
- The update snackbar (`components/pwa/update_prompt.pwa.tsx`) is replaced by `UpdateBanner`; tapping the version label takes a version it finds at once.
- zod runs jitless (`src/zod-jitless.ts`, first in the app, the service worker and both workers), so the CSP sees no eval probe.
- Sentry is out of the first bundle: no router wrapper and no static import on the sign-in page (first-load JS 2.27 MB → 1.81 MB).
- The top progress bar also shows during first reads and saves, with a 250 ms linger.
- A dropped network ("Load failed", "Failed to fetch") is logged as a warning, not an error.
- The bundle analyzer is opt-in (`yarn build:analyze`); `vite-plugin-pwa` is a dev dependency.

### Fixed
- `ReauthDialog` said nothing when Google or Apple sign-in could not start; it now says so and reports it.
- After Keep my account, the app could show the deletion page again for a few minutes: the one-shot fresh-session request did not survive the reload.
- The web client sent a placeholder `Authorization: Bearer token`, so no device cookie was issued on app calls.
- The index route warned that it rendered nothing; Back after "Keep my account" returned to the deletion page.

### Security
- Source maps are built hidden only when they go to Sentry and deleted after upload; the image strips `*.map` and `.dev/`.
- nginx resolves the backend and the Sentry ingest per request.

## [2.0.0] - 2026-11-16

### Added
- `public/robots.txt`.
- `nginx.security-headers.inc.template`: security headers and a report-only CSP (`CSP_ENFORCE`, `CSP_CONNECT_EXTRA`, reports to Sentry); the nginx image also passes the application MCP's own host to the backend.

- Profile: "Where you're signed in", "Your data and account" (download my data, delete my account, with the teams to leave first and a fresh sign-in when needed), and Leave / Delete on each team row.
- `/account/deletion-pending` (Keep my account) and `/legal/accept` (agree once per `LEGAL_VERSION` when `VITE_TERMS_URL` and `VITE_PRIVACY_URL` are set); Terms and Privacy links on the sign-in page and the profile.
- `wipeAllLocalData()`: deleting the account removes every local database, the stored files and the offline sign-in on this device; a device of a deleted account erases its copy the next time it opens online.

- The consent screen at `/oauth/consent` for an AI app asking to connect (platform named by its redirect host, write as the person's choice, navigation only to the request's own redirect URI) and "Connected apps" on the profile (narrow to read-only, disconnect, latest changes, the address to add).
- Signing in from an AI app's authorize request returns to it (the social `callbackURL` is the authorize URL; a copy is kept for the tab).
- The service worker and the dev proxy leave `/mcp` and `/.well-known/*` to the backend; nginx routes them there.

- Each device reports what it is and can do; the install offer and the profile's Install card follow this very device (an iPhone's Safari knows its Home Screen app).
- "Not now" on the notification asks comes back after 3, 7, 14, then 30 days, the same on every device.

- Component tests in jsdom (`// @vitest-environment jsdom`, `src/test/render.tsx`); `@testing-library/react`, `@testing-library/dom`, `jsdom`.
- `VITE_SENTRY_TRACES_SAMPLE_RATE`, `VITE_SENTRY_REPLAYS_SESSION_SAMPLE_RATE`, `VITE_SENTRY_REPLAYS_ON_ERROR_SAMPLE_RATE`.
- Removing a team member asks for confirmation.
- Team hosts: branded document, manifest, theme and navbar; the no-access page; the branding form with logo and icon upload.
- The Dockerfile takes `VITE_TENANT_ROOT_DOMAIN` as a build arg.
- RPC calls that are not team-scoped can pass `context: { noTeam: true }` and go out without waiting for the team header.
- Install dialog from `@khmyznikov/pwa-install` 0.7.0: Chrome's own install, Apple's Add to Home Screen steps, iPhone in-app browsers sent to Safari, Add to Dock on a Mac; the app's sheet for Android browsers other than Chrome and the menus. The sheets show the team's own name and icon on its host.
- Install card on the profile, install pictures in the manifest (`screenshots`), manifest `id`, `description`, `launch_handler`, `handle_links`.
- `scripts/generate-icons.mjs` and `scripts/install-shots.mjs`; the maskable icon and a monochrome notification badge.
- A notification tap opens its screen in the window already open, without a reload.

### Changed
- Sentry 11 (`@sentry/react`, `@sentry/vite-plugin` 11.12.0): `dataCollection` replaces `sendDefaultPii` (`utils/sentry_scrub.ts`: no user info beyond the id, no IP, cookies, headers, bodies or query strings); `beforeSendSpan` works on streamed spans and names an unresolved page load after the page's shape; Logs come from `consoleLoggingIntegration` alone (`enableLogs` is gone).
- @hookform/resolvers 7, @mui/x-date-pickers 9, pdfjs-dist 6 (thumbnails of PDFs need Chrome 125+ or Safari 18+), firebase 13, dotenv 18, Vite 8, Vitest 5, vite-plugin-pwa 2, react-router 8, jsdom 31, sharp 0.35 (`yarn generate:icons`; same pixels). The auth loader no longer writes the session into the router context, which nothing read. An e2e test covers the built service worker taking control and the app starting offline. Tests cover the journal entry form's validation, the reminder time picker and a PDF's thumbnail (e2e, through the MediaWorker the test build exposes on `window.__testHooks`).

- `.env.example` lists every key the app reads; its `VITE_OTEL_SERVICE_NAME` is `connected-repo-frontend` and its Sentry DSN is blank.
- The image is built on the shared install stages; blank build args are unset before Vite runs.

- A 401 from the server clears the offline sign-in, so a session ended elsewhere no longer opens offline.
- Team settings offer "Add Member" only for a shared team.

- Push registration rides the device report; no push token is cached in the browser; switching push off is per account on a shared device.

- Offline journal entries are pushed 20 per request.
- Sentry: no reachability probe at boot (direct first, the same-origin tunnel after a failed send); no PII; masked replays; URLs lose their query and hash; spans and breadcrumbs normalised; one release-name helper for runtime and source maps.
- Blank `VITE_TEST_PASSWORD` / `VITE_OTEL_SERVICE_NAME` count as unset.
- E2E auth setup waits for the session cookie instead of network idle.
- Every dialog opens as a drawer.
- The version label shows the package version, with the build commit in its tooltip.

### Fixed
- The dashboard's first-run redirect reads the router's live navigation state and location instead of `useNavigation()` from the render, so a click that has just started a navigation (Profile) is no longer replaced by the redirect.
- The test-mode sign-in no longer passes `callbackURL` to the email sign-in: Better Auth's client navigated there itself and the page's own replace aborted that load.

- The built page carried two manifest links (its own and the PWA plugin's), so a team's host still linked the shared app's manifest; it now carries one.

- Install did nothing on Chromium (the library was mounted with `disable-chrome`).
- Every push notification showed twice; the worker's icon path pointed at a missing file; a tap on a push without a link opened nothing.
- `maskable-icon-512x512.png` was listed in the manifest but missing.
- Switching team reads the session once past the cookie cache (`getSession` with `disableCookieCache`, in the loader) so the loader and the DataWorker agree on the new team instead of the cached one.
- Back after signing out could show a signed-in page from the back/forward cache; sign-in and sign-out now replace the history entry.
- Route errors and 404s render a page instead of a bare message.
- A Google sign-in that could not start did nothing; it now says so and is reported.
- The sign-in page no longer downloads the test fixture and faker.
- The time zone comes from the browser only; the plain-http IP lookup (blocked on https pages) is gone.
- A stray `@ts-ignore` in the PDF thumbnailer.

### Removed
- `utils/device.utils.ts` (replaced by `lib/device/device-env.ts`); the `push.fcmToken`, `push.fcmTokenRegisteredAt`, `push.bannerDismissed`, `push.initialPromptShown` and `pwa.installOfferAt` keys (cleared on start).

- The avatar's dropdown menu: the avatar opens `/profile`, which now holds Teams (switch, new team, team settings), Appearance and Sign out. The navbars show the active team's name as text.

### Security
- nginx (production and the dev sidecar) trusts `X-Forwarded-For` only from private ranges and sends the backend one address.

- Attachments open only http(s) URLs, in a new tab without opener.

## [0.1.0] - 2026-07-03

### Added

- Production Docker image with Nginx (`Dockerfile`, `nginx.conf.template`, `docker-entrypoint.envsh`) implementing a same-origin reverse proxy to the backend, plus build-time nginx config validation.
- Sentry envelope tunnel to bypass ad-blockers; git hash included in the Sentry release tag; secure sourcemap uploads via Docker build secrets.
- PWA installation persistence retry.

### Changed

- OAuth callback origin resolution hardened for reverse-proxy deployments.
- Improved abort detection in the oRPC client.
- Bundle analyzer no longer auto-opens in `vite.config.ts`.

### Fixed

- Service worker no longer interferes with backend routes; navigation denylist now covers `/api/*`.
- Improved SW update flow strategy.
- Reordered nginx entrypoint so Sentry variables are exported before template rendering.
