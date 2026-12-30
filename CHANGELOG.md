# Changelog

All notable changes to this package are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added
- Design direction for apps, from the site template: the `design-direction` skill with `craft.md`, `docs/design/brief.md`, `docs/prompts.md` and `docs/design/intake.md` (what was taken and refused).
- `yarn check:design` measures the app's rendered screens on a phone and a computer, light and dark, in the e2e run too; `yarn design:shoot` keeps a picture of each. `yarn lint:design` also fails on `transition: all` and words under 12px. `yarn lint:prompts`.
- The profile lists your devices with their push state, a page sets each kind of notification per channel, and "Get notified" on the journal list offers push on this device or email (root ADR-059). From MyPropInfo and Kosh.
- Notification choices per kind and channel (root ADR-059, from Kosh): a teammate's new entry and the reminder each go in the app, as a push and by email as the person chose (`users.notification_prefs`, one set per person across teams; defaults unchanged: in the app and pushed, no email). Push needs a device with push on; email a verified address. `LEGAL_VERSION` 2026-12-07 and the privacy notice name the new data.
- Email + password sign-in in every environment (ADR-020 revised, owner 2026-12-07; from Kosh 0532177): in production and staging the address is confirmed by an emailed link first; confirmation and reset links last one hour; a reset ends every session; limits per address and per client address; sensitive acts accept the password to confirm it's you (ADR-047). The emails go through the new Novu workflow `auth-email`, so production needs Novu with an email provider for password sign-up. Privacy notice updated, `LEGAL_VERSION` 2026-12-07.
- The installed app on an iPhone, iPad or Safari's Dock says on its sign-in page that it keeps its own sign-in (from MPI 26fa78c1).
- Every device runs a build the server still serves (ADR-056): the app looks for a new version every 30 minutes, on return and on reconnecting, and takes it on its own at the first moment nothing is in hand (no open form, typed field, team switch, sync push or upload), with a strip at the top that pushes the page down.
- Each user-app request names its build (`x-app-build`); a build older than `MINIMUM_APP_BUILD` (`apps/backend/src/configs/compat.config.ts`) is answered 426 `UPDATE_REQUIRED` and takes the new version, or shows "Update needed". Requests naming no build (mobile apps, OpenAPI, `/mcp`) are never refused.
- Dated compatibility shims (`COMPAT_SHIMS`) for anything an installed build still reads: a contract test fails, and Sentry is told at start, after a shim's last day.
- Error screens offer Try again (takes the new version first) and Reset app; `/reset` clears the saved app (service workers and Cache Storage only) from outside the app, keeping the sign-in and unsynced offline changes.
- Connected apps follow the app: `mcp_surface.contract.test.ts` fails when a user-app procedure is neither wrapped by an MCP tool nor listed as not for connected apps, and snapshots the wrapped procedures' fields (`yarn workspace @connected-repo/backend test:contract`, run by pre-push).
- `yarn lint:sql` (ADR-057): raw SQL in the backend carries `// raw-sql: <why>`; run in pre-commit, pre-push and CI.
- CI fails on a high or critical advisory in production dependencies (`yarn npm audit --all --recursive --environment production --severity high`); Dependabot opens npm security updates as one group.
- Agent rules: code and architecture hygiene (skill `hygiene`), errors first (`docs/sentry-triage.md`), reported bugs fixed test first; `docs/runbooks/notifications.md`.
- `docs/derived-apps-review-2026-12.md`: every change in MyPropInfo and Kosh considered, with what was copied and why the rest was not.
- Console, Users: where each person has the app installed, where they tried and stopped, and when they last opened it installed, with a filter to find whom to call and help, and each person's devices (from MyPropInfo).
- An app installed from a team's own host opens links in the window already open (`handle_links`, `launch_handler`), as the shared app does; both manifests read `@connected-repo/zod-schemas/app_manifest`.
- A dialog holding typed text asks "Discard what you typed?" (Keep editing / Discard) before the close button, a tap outside, Escape or Back drops it; dialogs rise above a phone keyboard while the page underneath stays still (ui-mui `AppDialog`, from Kosh).
- Pull to refresh in the installed app: a forced sync through the DataWorker and the screen's queries, never a reload; a focused field scrolls above a phone keyboard (from Kosh).
- After notifications are allowed in a browser, one toast offers to install the app (from MyPropInfo and Kosh).
- `docs/design/direction.md` (how screens look and behave) and `docs/design/voice.md` (how the product speaks), from MyPropInfo and Kosh, with a root agent rule pointing at both.
- `yarn lint:design` (`scripts/lint-design.mjs`, from Kosh): no colour literal or named font outside the theme unless it carries `// design-literal: <why>`; run in pre-commit, pre-push and CI.
- Skill `user-signals` (from MyPropInfo, made generic): read Sentry, the database read-only and interviews to understand the people using the app. The `hygiene` skill checks screens and words too.

### Changed
- Tables (console lists, the journal table view) run on MUI X Data Grid behind ui-mui's `table/DataTable` and its `DataColumn<T>` type; `material-react-table`, which has no MUI 9 release, is gone. Rows grow with their content, and the console tables have a search box, column and filter buttons, and CSV download.
- Backend traces come from the backend's own OpenTelemetry SDK and go to Sentry over OTLP (ADR-058, replacing ADR-055). Sentry keeps errors and trace-lifecycle profiles; each request's spans link to its profile. Spans carry the release, the SQL as `db.statement` and the route as `http.route`, and leave without bound SQL values, client IPs, query strings or Redis arguments. `yarn check:sentry` checks the OTLP export, that no span is sent twice, and the profile link.
- **Upgrade note (deployers)**: new optional backend variable `OTLP_TRACES_URL` (blank: spans go to Sentry's OTLP endpoint for `SENTRY_DSN`; nothing else to set). A self-hosted Sentry needs a version that accepts OTLP traces (`/api/<project>/integration/otlp/v1/traces/`). `SENTRY_TRACES_SAMPLE_RATE` and `SENTRY_PROFILES_SAMPLE_RATE` keep their meaning.
- `firebase` 13.4 (its Crashlytics takes `@opentelemetry/api` 1.10), so the repository keeps one copy of the api while the backend moves to OpenTelemetry 3.
- The stock palette reaches WCAG AA (4.5:1): the light theme's primary, success, error and info are darker shades of the same hues, dark-mode fills carry black text, and `contrastThreshold: 4.5` gives a team's own primary readable text (ui-mui ADR-U14).
- Notification wording (push, in-app, email, the settings card, the permission dialog and the push banner) follows `docs/design/voice.md`: the news as the title, no emoji, buttons that name what they do, errors through `describeError`.
- Novu workflows are `@novu/framework` code on the bridge (`/api/novu`, root ADR-059, replacing ADR-044): a start syncs Novu only when the workflow code changed, with retries; `yarn workspace @connected-repo/backend novu:sync` by hand, `novu:pull` before changing one. `NOVU_BRIDGE_URL` (optional). From MyPropInfo and Kosh.
- Signing in during the 30-day grace period cancels an account deletion, and the app says so once (ADR-046 revised, owner 2026-12-07; from Kosh fed1ff6). Keep my account and the console's keep/delete stay.
- Advisories: `resolutions` for `@grpc/grpc-js`, `websocket-driver` and `ws`, and `vite-plugin-pwa` as a dev dependency, take production dependencies to no high or critical advisory. Biome refuses `@ts-ignore`.
- The application MCP runs on MCP SDK v2 (`@modelcontextprotocol/server` 2.4, `@modelcontextprotocol/node` 2.1; root ADR-045). Tools, their inputs and hints, sign-in and refusals are unchanged. Input schemas now say JSON Schema 2020-12, and calling a tool the connection was not granted is a JSON-RPC "not found" error instead of a tool error. The `cross-spawn` resolution is gone: no production dependency uses it now.
- Every dependency is on its latest release, majors included, one gated commit per major. Within their majors: Better Auth 1.7.30, oRPC 1.17.3, Sentry 11.23 in the frontend too (one `@sentry/core`), Novu 3.21, orchid-orm 1.78, TanStack Query 5.108, React Router 8.5, Vite 8.4, Vitest 5.1, Biome 2.6.10, turbo 2.11.14 (the images install the root's turbo; `check:deploy` holds them to it) and the rest.
- MUI 9 (`@mui/material`, `@mui/icons-material` 9.6; ui-mui ADR-U15). System props are gone: `<Box mt={2}>` and the like are `sx`, slots are `slotProps`. Typography's `color` takes palette names (`textSecondary`, `textDisabled`, `textPrimary`, `primary`, `error`); a path such as `"text.secondary"` still type-checks but paints nothing, so `yarn lint:design` now fails on one. Screens look as they did on MUI 7.
- Yarn 4.19 replaces Yarn 1 (`node-modules` linker, so the tree looks as before). The release is committed (`.yarn/releases`, `yarnPath`), so any `yarn` runs it, CI's and the images' Yarn 1 included. CI runs `yarn install --immutable` and `yarn dedupe --check`; the images install with `--immutable` and the backend's runtime with `yarn workspaces focus --all --production`. Every workspace declares the peers its dependencies ask for: the backend now lists `zod` (it imported it without declaring it), `zod-to-json-schema` (Novu's framework imports it) and Better Auth's peers; the frontend lists `ulid`; the apps list ui-mui's and zod-schemas' peers. The root `package.json` has no `dependencies` any more (`zod`, `ulid` and `@orpc/server` sat there for workspaces that did not declare them).
- **Upgrade note (developers)**: after pulling, run `yarn install` once (it migrates `node_modules`; `yarn install --frozen-lockfile` is now `yarn install --immutable`). The git hooks are set by `postinstall` now (Yarn 4 runs no `prepare`). `yarn -s` is gone; `yarn outdated` is `yarn upgrade-interactive`.
- Both nginx images resolve the backend (and the Sentry ingest) per request, so a backend that is down or not yet on the network no longer keeps them from starting.
- **Upgrade note:** every production and staging deployment serves the application MCP at `https://mcp.<root>/mcp`. Set `MCP_PUBLIC_URL=https://mcp.<root>` (the backend refuses to boot without it; compose refuses to start the frontend without it). `VITE_API_URL` may be left blank: it defaults to `WEBAPP_URL`.

### Fixed
- The production audit passes again: `node-gyp` 13.2 moves to `tar` 8, so the list of ignored `tar` advisories in `.yarnrc.yml` is gone.
- The server stays up when Postgres closes an unused connection (`idle_session_timeout`, 57P05): nothing listened to the pool's `error` event, so it became an uncaught exception and the API restarted. The connection is dropped and the next query opens another.
- A person's picture kept as a path on the app's own host (`/media/avatar/…`) no longer answers 500 on every call that shows that person (`userImageZod`), and a value that is neither a path nor an http(s) address is refused on a profile update and left out at sign-up.
- Confirm it's you did nothing visible when Google or Apple sign-in could not start (from MPI 1ece99fe).
- Connected apps: the token exchange and every refresh were refused (403, missing Origin) because a device cookie was written into the OAuth server's machine calls; ChatGPT could not connect (its `private_key_jwt` metadata document was refused).
- Malformed input was a 500 reported to Sentry; refusals such as `REAUTH_REQUIRED` and `LEAVE_TEAMS_FIRST` lost their code and data, so the sign-in-again flow never opened. Error replies no longer name tables or constraints.
- An insert without an id on a team-stamped table put a fresh id in `team_id` (pqb 0.73); stamps are runtime defaults now.
- Toasts were silent to screen readers while a dialog was open.
- Console sign-in: when Google sign-in could not start (the backend refused it, or the network failed), the button only came back; the page now says so. The console has unit tests (`yarn workspace @connected-repo/superadmin test:run`). From MyPropInfo 1ece99fe.

### Security
- No source maps or bundle report are served: maps are built hidden only for Sentry and deleted after upload, and the images strip any left.

## [2.0.0] - 2026-11-16

### Upgrading from 1.x
This release breaks deployments of 1.x. In order:
- **Node 26** is required (`engines.node` `>=26`, `.nvmrc`, `ARG NODE_VERSION=26` in the three Dockerfiles): upgrade local Node and CI runners. The images install Yarn 1.22.22 with npm. Editors need the TypeScript 7 setup in `CONTRIBUTING.md`.
- **Redis 8** is required next to Postgres: set `REDIS_URL`. Redis holds only rate limits and short-lived state, so an old Redis volume can simply be dropped.
- **Migrations** `0008` to `0017` (`yarn db up`; the backend image runs them on start). Before deploying, count the rows of `subscriptions`, `api_product_request_logs` and `pg_tbus_task_log`: `0008` turns their `team_api_id` from `uuid` into `varchar(26)` in place, and a uuid already stored there needs a look first. New tables: `operator_audit_log`, `devices`, `connected_app_actions`, `storage_object_deletions`, `erased_device_keys` and the OAuth provider's `oauth_clients`, `oauth_access_tokens`, `oauth_refresh_tokens`, `oauth_consents`, `oauth_resources`, `oauth_client_resources`, `oauth_client_assertions` (`0017_oauth_provider_resources`, for Better Auth 1.7.25). New columns: the team branding columns of `teams_app` (`slug`, `app_name`, `app_short_name`, `tagline`, `primary_color`, `secondary_color`, `background_color`, `pwa_icon_url`), `teams_api.writes_as_team_member_id`, `sessions.device_key`, `users.asks`, `users.deletion_requested_at`, `users.legal_accepted_version`, `users.legal_accepted_at`.
- `devices` replaces `push_devices`, which is no longer read or written; it stays until the next release drops it, as does `rate_limits`.
- **API keys**: the OpenAPI journal create-request writes as the key's team member. Set `teams_api.writes_as_team_member_id` for every key that creates entries (`apps/backend/AGENTS.md`, ADR-B13); until then those calls are refused (403).
- **The Novu bridge is gone**: remove any `/api/novu` routing and the post-deploy `novu sync` hook. The backend creates or updates its workflows at boot.
- **Env vars**: compare your deployment with `deploy/prod.env.example` / `deploy/staging.env.example`, the three `.env.example` files and `deploy/README.md`; `yarn check:deploy` checks the repository's own files. Removed: `OTEL_TRACE_EXPORTER_URL`, `SESSION_SECRET`, `INTERNAL_API_SECRET`, `DB_SCHEMA`, `CRON_JOB_*`, `SUPRSEND_*`, `DOCKER_STOP_TIMEOUT`, the backend's `VITE_SENTRY_DSN`; `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` were never read (the code reads `GOOGLE_WEB_CLIENT_ID` / `GOOGLE_WEB_CLIENT_SECRET`).
- **Deploy files changed**: `docker-compose.yml` is gone; `docker-compose.prod.yml`, the three Dockerfiles (the console is a third image) and `deploy/` are new or rewritten. Set the backend's `TRUSTED_PROXY_COUNT`: `1` behind the shipped nginx and Traefik, `0` when clients reach the backend directly; otherwise per-address limits key on the proxy. After the first 2.0.0 deploy, run `yarn workspace @connected-repo/backend auth:encrypt-tokens` once per environment.
- **Sentry 11**: self-hosted Sentry must be 26.4.2 or later. Transactions become spans: move dashboards, alerts and saved searches built on transactions to spans. `OTEL_TRACE_EXPORTER_URL` is removed; there is no second trace destination.
- **Sign-in doors**: email + password works only under `NODE_ENV=test`, and the phone-code plugin is gone. An account that signed in only with an email password must use Google or Apple with the same email address; an account made by phone code has no real email address and can no longer sign in.
- **Account deletion**: a person must first leave or delete their teams (the request is refused while they belong to a shared team). The account is then removed after the 30-day grace period by a daily purge; operators can keep it or delete it now from the console's Users page.
- **Team invitations**: adding a member by email or phone always creates a pending invitation, claimed when that person signs in with a verified address; an add no longer joins or reveals an existing account.
- **Browsers**: PDF thumbnails need Chrome 125+ or Safari 18+ (pdf.js 6); an older browser attaches the PDF without one.

### Added
- `docker-compose.prod.yml` for a Dokploy Compose deploy (production and staging from `deploy/prod.env.example` / `deploy/staging.env.example`, Traefik labels, a DNS-challenge wildcard certificate for team hosts, bundled Postgres and Redis behind profiles), and `deploy/dokploy/` for one Dokploy Application per Dockerfile (Swarm start-first); runbook `deploy/README.md`.
- One shared dependency install for all three images (`manifests`/`deps` stages, BuildKit cache `yarn-monorepo`); the superadmin console has its own nginx image.
- `yarn check:deploy`: the env schemas, example env files, build args, compose and deploy files agree, and the shared install stages are identical. CI runs it, validates the compose files, and builds and runs the three images (`scripts/check-images.sh`).
- Security headers on both nginx images; a report-only Content-Security-Policy on the app (`CSP_ENFORCE=true` enforces it), reported to Sentry.
- The superadmin console and a persistent Redis in the dev stack; `docs/runbooks/sentry.md` and `docs/runbooks/launch-checklist.md`.

- Delete my account from the profile: after leaving or deleting your teams, a 30-day grace period during which you can keep the account; then everything is deleted, including uploaded files, and your other devices erase their offline copy.
- Download my data: one JSON file of your own data from the profile.
- "Where you're signed in": see your sessions and sign out of any other device, or all of them.
- Leave a team; delete a team from the profile.
- Terms and Privacy: links on the sign-in page and the profile (`VITE_TERMS_URL`, `VITE_PRIVACY_URL`), a recorded agreement asked again when `LEGAL_VERSION` changes, and placeholder texts in `docs/legal/` that a fork must replace.
- Operator runbook for account deletion; the console shows each account's deletion state and can keep or delete-now a requested account, both recorded in the audit trail.

- Application MCP at `/mcp`: people connect Claude, ChatGPT and other AI apps to their account through OAuth 2.1 (Better Auth OAuth provider, dynamic registration, Client ID Metadata Documents, PKCE, opaque hashed tokens) and use them on their teams and journal (`whoami`, `list_teams`, `list_team_members`, `list_journal_entries`, `get_journal_entry`, `list_prompts`, `create_journal_entry` with preview and confirmation).
- Consent screen at `/oauth/consent` and "Connected apps" on the profile (narrow to read-only, disconnect, latest changes).
- `MCP_PUBLIC_URL` to serve the MCP on its own host; runbook `docs/runbooks/connected-apps.md`; MCP Registry skeleton in `deploy/mcp-registry/`.
- Team invitation emails and a test push through Novu; workflows kept in code and in the Novu dashboard, the newer winning at boot (see `apps/backend/CHANGELOG.md`).
- Skill `novu-pull` and the AGENTS rule "Novu workflows and templates".

- Git hooks in `.githooks/` (installed by `yarn install`): Biome on staged files before a commit; knip and the typecheck before a push.
- CI: run on demand (`workflow_dispatch`), a knip step, a Redis service container for the backend tests.
- Redis 8 next to Postgres in `docker-compose.dev.yml` and `docker-compose.prod.yml`; the backend requires it (`REDIS_URL`) for its rate limits (see `apps/backend/CHANGELOG.md`).
- Light / Dark / System on the profile page, saved to the account and kept for offline start.
- `packages/ui-mui`: `ConfirmDialog`, `When` + `utils/relative_time`, `AppErrorBoundary`, `ErrorScreen`, `AppToastContainer`, `DrawerTransition`; every dialog opens as a drawer; fields type at 16px on touch screens.
- `packages/zod-schemas/src/env_utils.ts`: blank-means-unset env primitives.
- The theme's accessibility floor: focus ring, reduced motion, 44px touch targets on touch screens.
- Back closes an open dialog or drawer (`useBackCloses`).
- `apps/superadmin`: the operator console (Teams with members, Users, Feature flags, Audit) behind Google sign-in and the super-admin allowlist; `yarn dev` serves it on :5175.
- Backend: the super-admin router over oRPC at `/api/super-admin`; `listTeams`, `getTeam`, `listUsers`; `ping` returns the operator's name.
- `packages/ui-mui`: `QueryState`, `PageHeader`, `DataTable`, `utils/rpc_errors`, `utils/api_origin`.
- Operator audit trail: `operator_audit_log` and `withOperatorAudit` (every super-admin change with who, before, after, reason, IP); `auditList`; the console's Audit page.
- "Sign out everywhere" for an account from the console's Users page (`revokeUserSessions`, with a reason, audited).
- Team white-labelling on the team's own host: `<slug>.<root>` is the team's private, installable PWA with its own name, logo, colours, tab icon and manifest. Only members get in. The operator assigns the subdomain in the super-admin console; Owners and Admins edit the rest under Team Settings → Branding & private app.
- Installing the app works on Chromium (the library's dialog with Chrome's own prompt, Apple's steps on iPhone and Mac), with an Install card on the profile and install pictures in the manifest; a notification tap opens its screen in the window already open (see `apps/frontend/CHANGELOG.md`).
- One device record per account and device (installs, push address, permissions), named by the `app_device` cookie or a native app's `x-device-id`; "Not now" on the device asks comes back after 3, 7, 14, then 30 days (see `apps/backend/CHANGELOG.md`, `apps/frontend/CHANGELOG.md`).
- `packages/zod-schemas` runs its own tests (`test:run`): the device, install-try and ask rules.

### Changed
- Sentry 11 (`@sentry/*` and `@sentry/vite-plugin` 11.12.0) in the backend and the frontend. Sentry owns the backend's tracing: one `Sentry.init` instruments HTTP, Postgres and Redis, and takes in oRPC's procedure spans (and any span the app makes through `@opentelemetry/api`, the portable way to make one) through `enableOpenTelemetrySetup`; W3C `traceparent` goes out and is accepted in; spans are streamed, so there are no transaction events. Data collection is an explicit allow list in both apps (`dataCollection`; Sentry 11 would otherwise collect cookies, headers, bodies and database query data), and `yarn check:sentry` proves it against the built backend in CI.
- **Upgrade note:** self-hosted Sentry needs 26.4.2 or later. Dashboards, alerts and saved searches built on transactions must move to spans (`span.op:http.server`, `is_segment:true`); span names are low-cardinality now (a server span is named by its method, `GET`, with the path in `url.path`; a query by its operation and table, `SELECT "journal_entries"`).
- Runtime moved to Node 26 (engines, .nvmrc, Dockerfiles, CI). Docker images install Yarn 1.22.22 with npm. Sentry moved to 10.78 with it (its profiler ships Node 26 binaries for glibc and musl), and `tsx` to 4.23.
- The build scripts call `turbo`, `tsc-alias` and `vite` directly instead of through `npx`.
- Dependencies refreshed to the latest release inside each one's current major, and the lockfile deduplicated (one zod, one React, one `@opentelemetry/api` 1.9.x, one Vite). Known advisories (`yarn audit`) down from 362 to 7 (2 high, none critical) with the majors below; every one left waits on upstream (`@grpc/grpc-js` in Firebase's Firestore, which the app never bundles; Workbox's build tooling). Still on their current major: MUI 7, Sentry 10 with OpenTelemetry 2, Yarn 1 (reasons in `AGENTS.md`).
- Better Auth 1.7.25 (`better-auth`, `@better-auth/core`, `@better-auth/oauth-provider`), which clears its two critical advisories. The OAuth provider's new client, token and resource columns and tables come with migration `0017_oauth_provider_resources`. Signing out of the app ends the AI-app access tokens issued under that session; the app stays connected through its refresh token.
- Major upgrades: concurrently 10, dotenv 18, @hookform/resolvers 7, @mui/x-date-pickers 9 (on MUI 7), pdfjs-dist 6 (PDF thumbnails need Chrome 125+ or Safari 18+; older browsers attach without one), @novu/api 3, firebase 13, firebase-admin 14 (modular API), knip 6, Vite 8, Vitest 5, vite-plugin-pwa 2, react-router 8, ioredis 6 (kept on the RESP2 wire protocol), jsdom 31, TypeScript 7 (the native compiler; CONTRIBUTING.md has the editor setup), sharp 0.35 (icon generator). Images: nginx 1.30, Redis 8 (compose and CI); GitHub Actions checkout, setup-node and upload-artifact v7, still pinned by commit. pdf.js, the Novu SDK and Firebase Admin each clear an advisory.
- Biome 2.6. Markdown is not run through its formatter.
- The backend image smoke-tests its runtime stage against `apps/backend/.env.example`, which therefore passes the schema as committed.
- Docker builds upload source maps again (`turbo.json` passes `SENTRY_UPLOAD_SOURCEMAPS` through).
- The application MCP's own host (`MCP_PUBLIC_URL`) is `mcp.<root>`, routed by the team-host wildcard to the frontend nginx, which passes it to the backend; `mcp` is a reserved team slug.

- Sensitive actions ask you to sign in again when your session is older than 10 minutes.
- A personal team no longer accepts members.
- When the server ends a session, the device no longer opens offline with the old account.

- `better-auth` and `@better-auth/core` pinned to `1.5.0` (the OAuth provider plugin's exact peers).
- Signing in from an AI app's authorize request returns to that request instead of the dashboard.
- OAuth access tokens are refused on the oRPC routes.

- Biome no longer formats `apps/backend/src/novu/{workflows,layouts}` (files written by `novu:pull`).

- CI runs on `ubuntu-24.04` (Playwright 1.58 has no chromium for `ubuntu-latest` = 26.04); lint now fails the build.
- `apps/backend/.biome.json` extends the root config, so the backend is checked at 100 columns with the root's rules.
- `knip.jsonc` lists the service worker and the two module workers as frontend entries.
- `.dockerignore` excludes `.env` files at any depth; `.gitignore` keeps `.env.test` files and ignores `dump.rdb`.
- The root Biome formatter covers every package (its `includes` globs matched only files at the repository root); the whole repository is formatted with it.
- Packages that are imported directly are declared in their workspace's `package.json` (`pqb`, `@opentelemetry/core`, `@orpc/standard-server-node`, `@orpc/contract`, `@novu/js`, `workbox-strategies`).
- `packages/ui-mui` declares its peers as devDependencies too.
- `packages/zod-schemas` imports its own files relatively; the `@zod-schemas/*` and `@ui-mui/*` tsconfig aliases are gone.
- `zTimezone` accepts IANA zones only on input; the stored zone is read leniently by Better Auth.
- `turbo run test:run` builds dependencies first.

### Fixed
- The dashboard's first-run redirect could still replace a navigation the person had just started (Profile from the dashboard landing on the new-entry page): it checked the navigation state of the render, which the router publishes in a transition and so can lag a click. It now checks the router's live state and location.
- The test-mode sign-in started two page loads to the dashboard (Better Auth's client follows a `callbackURL` given to the email sign-in, then the page replaced the location), so the first was aborted; it now makes the one replace.
- The dashboard's first-run redirect to a new entry no longer replaces a navigation the person started while their entries were loading (opening the profile from the dashboard could land on the new-entry page).
- The journal entry's attachment preview no longer remounts on every render of the entry (it was a component declared inside a component), so its fall-back from the thumbnail to the main image sticks.
- The backend image now ships the dependencies Yarn could not hoist (`apps/backend/node_modules`, e.g. `@better-auth/oauth-provider`); the server failed to start without them.
- The dev stack mounts Postgres 18's data volume where that image expects it (`/var/lib/postgresql`).
- CI's compose check gives the dev compose file all three example env files (it reads `apps/frontend/.env` and `apps/superadmin/.env` too), so it no longer stops on a missing file.

- Deleting a team now removes every member's access (members' devices drop it at their next sync) instead of leaving the deleted team usable.
- Deleting an account no longer deletes the shared teams it created.
- Shutdown now stops the silent-sync timer.

- Switching teams on the profile page silently reverted: better-auth's 5-minute session cookie cache handed the loader the old team. The loader now reads the session uncached once after a switch (a one-shot flag, `session_refresh.client.ts`), and the offline auth cache is re-saved with the new team.
- The theme snapped back after every toggle (the theme context handed out a new setter on each render); toasts drew white on white under the "system" theme.
- A top-level crash rendered a fallback that itself threw (`useRouteError()` outside the router).

Defects of 1.x fixed in this release (details in `apps/backend/CHANGELOG.md` and `apps/frontend/CHANGELOG.md`):
- The API product's `subscriptions.team_api_id`, `api_product_request_logs.team_api_id` and `pg_tbus_task_log.team_api_id` were `uuid` while the ids are ULIDs, so every write failed; they are `varchar(26)`.
- `subscriptions.active` ignored its `apiProductSku` filter.
- Native Google sign-in: the hook that should check an iOS or Android id token against that app's client id edited a property Better Auth never reads.
- Table classes and the database disagreed on indexes; every index is declared on its table class and `yarn db g check_no_drift` writes nothing.
- The committed `openapi_pretty.json` was stale; CI checks it now (`check:openapi`).
- `packages/zod-schemas` imported itself through its own alias.
- A Google sign-in that could not start did nothing; it now says so and is reported.
- The time zone fell back to a plain-http third-party lookup (blocked on https pages); it comes from the browser only.
- `notifications.testSendPush` triggered a `test-push` workflow that did not exist; the journal fan-out compared the ULID team id as a `uuid` and failed on every run.
- Install did nothing on Chromium (the library was mounted with `disable-chrome`).
- The client address came from `X-Forwarded-For` / `X-Real-IP`, headers a client can set; it is now counted from the trusted proxies only (`TRUSTED_PROXY_COUNT`).
- Email + password sign-up and phone-code sign-in were open in production; email + password now works only in tests and the phone plugin is gone.

### Removed
- The backend's own OpenTelemetry SDK and the optional second trace destination `OTEL_TRACE_EXPORTER_URL` (remove it from deployments); the packages only it used: `@sentry/opentelemetry`, `@opentelemetry/core`, `exporter-trace-otlp-http`, `instrumentation-http`, `instrumentation-pg`, `resources`, `sdk-node`, `sdk-trace-node`.
- `docker-compose.yml` (Postgres and Redis only): `docker compose -f docker-compose.dev.yml up postgres redis` does the same.
- Unread env vars: `SESSION_SECRET`, `INTERNAL_API_SECRET`, `DB_SCHEMA`, `CRON_JOB_*`, `SUPRSEND_*`, `DOCKER_STOP_TIMEOUT`, the backend's `VITE_SENTRY_DSN`, the misnamed `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` and the frontend image's `VITE_SENTRY_RELEASE` build arg (the build sets it from the commit).

- Unused dependencies: `dayjs` and `@types/node-cron` (backend), `axios`, `mp4box` and `zustand` (frontend), `@types/react-dom` (ui-mui).
- Unused helpers reported by knip: the pg-tbus task query module, the dayjs time-zone helper, `isSystemContext`.

### Security
- nginx no longer trusts a client's `X-Forwarded-For`: only the proxy in front (private ranges) is trusted, and the backend receives exactly one address, in every proxied location and in the dev sidecar. Per-address limits and the API key address allowlist can no longer be dodged with a forged header. `TRUSTED_PROXY_COUNT=1` in both deploy modes and the dev compose stack.
- `/robots.txt` on the API host disallows everything; the app's `robots.txt` keeps crawlers off `/api/`, `/mcp`, the OAuth documents and the sign-in and consent pages.

- Connected apps may register only `https:` or loopback `http:` (with a port) redirect URIs, without fragment or userinfo, by registration and by metadata document; the consent page navigates only to its own request's redirect URI.
- Metadata-document fetches are limited per IP and in total, registrations in total per day, and the number of registered apps is capped; apps nobody connected are removed after a week.
- Each `/mcp` call checks that the resource served is one the tokens were issued for.

- CI runs with a read-only token and SHA-pinned actions (Dependabot keeps them current).
- The OpenAPI super-admin surface (`/super-admin/`) requires `x-csrf-token: orpc` in production and staging.

## [1.1.0] - 2026-07-03

### Changed

- `.dockerignore` updated to support the new frontend Docker build (includes backend sources for type resolution).
