# Changelog

All notable changes to this package are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added
- `OTLP_TRACES_URL` (optional): an OTLP/HTTP traces URL to send spans to instead of Sentry.
- A team's manifest (`buildTenantManifest`) carries `handle_links`, `launch_handler`, `display_override`, categories, lang (`APP_MANIFEST_COMMON`) and `related_applications` naming its own address.
- `devices.list` (`list.devices.service.ts`): the person's devices, last seen first, with whether the app is installed and push is on there, and which is this one; `deviceListItemZod`.
- `notify()` (`modules/notifications/services/notify.notifications.service.ts`): the fan-out and the reminder pick each person's channels and queue one `notification_dispatch` with the switches, or nothing; `notifications.preferences` / `setPreferences`; `users.notification_prefs` (migration 0019, in the export). The journal entry and reminder workflows gain an email step and skip the channels that are off; entry links open the team's own host.
- Email + password in every environment (`auth.config.ts` `emailAndPassword`, `emailVerification`): confirmation required in production and staging, one-hour links, `revokeSessionsOnPasswordReset`. `services/auth_email.auth.service.ts` queues the Novu workflow `auth-email` (`novu/workflows/auth_email.workflow.ts`: one email step, payload `kind`, `url`, `appName`, `name`). Under NODE_ENV=test the last link per address is served at `GET /api/test/auth-emails`.
- `services/attempt_limits.auth.service.ts`: limits per address (hashed) and per client address on `/sign-in/email`, `/sign-up/email`, `/request-password-reset` and `/send-verification-email` (`429 TOO_MANY_ATTEMPTS`, `Retry-After`), HTTP requests only.
- `PASSWORD_MIN_LENGTH` and `PASSWORD_MAX_LENGTH` in `@connected-repo/zod-schemas/account.zod`.
- `configs/compat.config.ts`: `COMPAT_SHIMS` (dated, checked by `compat.contract.test.ts`, reported to Sentry at start when overdue) and `MINIMUM_APP_BUILD`; the user-app handler answers an `x-app-build` older than the minimum with 426 `UPDATE_REQUIRED` and allows the header in CORS (root ADR-056).
- `events/task_failures.ts`: every failed pg-tbus task is logged and sent to Sentry (tag `handler: <task>`) before its retry; the webhook's expected HTTP and SSRF refusals are not reported.
- Better Auth's logged errors go to Sentry (`handler: better-auth`).
- `test:contract` (`vitest.contract.config.ts`) and `modules/user_mcp/mcp_surface.contract.test.ts` + snapshot.
- Super-admin: `listUsers` rows carry an app summary and take an `app` filter; `listUserDevices` lists one account's devices without their push address or key.

### Changed
- Tracing is our own OpenTelemetry `NodeSDK` (`otel.sdk.ts`, root ADR-058): http, pg, ioredis and oRPC instrumentations, `utils/trace_sampler.utils.ts`, OTLP export to Sentry's endpoint for `SENTRY_DSN` (or `OTLP_TRACES_URL`) through `utils/scrub_span_exporter.utils.ts`; `utils/sentry_span_processor.utils.ts` stamps `sentry.release` and keeps trace-lifecycle profiling; `utils/sentry_trace_propagator.utils.ts` reads and writes `sentry-trace` beside `traceparent`. `Sentry.init` keeps errors and profiles and sends no span. Spans flush at graceful shutdown (`closeTracing`). OpenTelemetry 3 / 0.302, `@sentry/node` and `@sentry/profiling-node` 11.23.
- Novu on the bridge (root ADR-059): workflows in `src/novu/workflows` are `@novu/framework` code (same ids and wording) served at `/api/novu` (`request_handlers/novu.handler.ts`, HMAC-checked); at start `novu/sync_on_start.ts` syncs the bridge once when the code's fingerprint differs from `novu_sync_state` (migration 0018) or Novu lacks a workflow, retried after 8 s, 30 s and 2 min. `novu:sync` added; `novu:pull` writes `.novu-pull/<id>.json`; `novu:status`, `novu:check` and `ensureNovuWorkflows` removed; the build is `tsc && tsc-alias` again.
- A new session cancels a pending account deletion (`cancelDeletionOnSignIn`); `rpcProtectedProcedure` re-reads the row when the cookie copy says pending. `REAUTH_REQUIRED` names `credential` for a password account.
- `WEBAPP_URL`, `VITE_API_URL`, `S3_ENDPOINT` and `REDIS_URL` errors say what a valid value looks like and, for the URLs, what was given.
- Raw SQL carries `// raw-sql: <why>` (root ADR-057); the new-entry fan-out reads its recipients through Orchid.
- Request-context stamps (`team_id`, `created_by_team_member_id`) are runtime defaults (`stampedOnInsert`), never `setOnCreate`.
- `MCP_PUBLIC_URL` is required for a production or staging boot (an https origin, no path); `VITE_API_URL` blank means `WEBAPP_URL`.
- MCP SDK v2: `@modelcontextprotocol/sdk` 1.32.2 is replaced by `@modelcontextprotocol/server` 2.4.0 and `@modelcontextprotocol/node` 2.1.2 (`NodeStreamableHTTPServerTransport`, still stateless with JSON responses), and `@modelcontextprotocol/client` 2.4.0 in the tests. `defineTool` hands the SDK a `z.object` of the tool's shape plus `request`; tools are written as before. The transport reads at most `DEFAULT_BODY_LIMIT_BYTES`. On the wire: input schemas say JSON Schema 2020-12, `execution.taskSupport` is gone, validation messages lose their "MCP error -32602:" prefix, and an ungranted (unlisted) tool is a JSON-RPC -32602 "not found" error, not a tool error.

### Fixed
- `surviveClosedConnections` (`db/pool_errors.db.ts`) gives a `pg` pool and its clients `error` listeners: the ORM's pool (`db/adapter.db.ts`) and the event bus's, which `events/tbus.ts` now makes itself and `stopTbus` closes.
- `userImageZod` (`@connected-repo/zod-schemas/user.zod`) types `users.image` everywhere; `services/user_image.auth.service.ts` holds Better Auth's user writes to it (`400 INVALID_IMAGE`).
- The OAuth server's machine endpoints (`/api/auth/oauth2/token`, `introspect`, `revoke`, `register`) get no device cookie and drop one that arrives; the token exchange and refresh were refused with 403 `MISSING_OR_NULL_ORIGIN`. Tests run Better Auth's Origin check.
- A Client ID Metadata Document may name `private_key_jwt` with a `jwks_uri` on its own origin (ChatGPT).
- `errorParser`: oRPC's `ValidationError` is found by class (bad input is a 400); a handler's refusal keeps its code and data; a missing column or table is a 500; duplicate and bad-reference replies keep only `fieldErrors`.
- An insert with neither id nor team on `journal_entries` or `files` swapped the two values (pqb 0.73).

## [2.0.0] - 2026-11-16

### Added
- Sentry release per deploy: `<OTEL_SERVICE_NAME>@<short commit>` from the image's `.build-sha` (`SENTRY_RELEASE` still overrides).
- `GET /robots.txt` answers disallow-all.

- `account.*` on the user-app router: `deletionBlockers`, `requestDeletion`, `cancelDeletion`, `exportData`, `listSessions`, `revokeSession`, `revokeOtherSessions`, `acceptLegal`, and the public `localDataErasure` / `ackLocalDataErasure` (device cookie only).
- The daily `purge_deleted_accounts` cron (`purgeAccount`), the `storage_object_deletions` bucket queue (`DeleteObjects` in batches of 1 000) and `erased_device_keys` (migration `0016_account_lifecycle`).
- `teams.leaveTeam`; console procedures `cancelAccountDeletion` and `purgeAccountNow` (audited); `deletionRequestedAt` in `listUsers`.

- The application MCP at `/mcp` (`request_handlers/user_mcp.handler.ts`, `modules/user_mcp`): Better Auth's OAuth provider (`@better-auth/oauth-provider` 1.5.0), tables `oauth_clients`, `oauth_access_tokens`, `oauth_refresh_tokens`, `oauth_consents` and `connected_app_actions` (migration `0015_connected_apps`); seven tools over a curated client of the user app's procedures; discovery at `/.well-known/oauth-protected-resource/mcp` and `/.well-known/oauth-authorization-server/api/auth`.
- Open client registration in front of Better Auth's (`oauth_registration.handler.ts`): app-chosen metadata only, PKCE forced, redirect URIs `https:` or loopback `http:` with a port; 10 a minute per IP, 500 a day in total, at most 5000 apps. Client ID Metadata Documents fetched through the SSRF guard (per document, per IP and in total). The daily `oauth_clients_cleanup` cron removes apps nobody connected after a week.
- `connectedApps.address`, `list`, `describe`, `setScopes`, `disconnect` on the user-app router.
- `MCP_PUBLIC_URL`: serve `/mcp` on its own host (the API host answers 404 for it).
- Log redaction for OAuth wire names (`access_token`, `refresh_token`, `client_secret`, `code_verifier`).

- Novu workflows and the email layout as code objects with `updatedAt` (`src/novu/workflows`, `src/novu/layouts`); `ensureNovuWorkflows` at boot creates missing ones and updates Novu only when the code is newer, so dashboard edits are kept.
- `yarn novu:status`, `yarn novu:pull`, `yarn novu:check` (first step of `yarn build`); skill `novu-pull`.
- `test-push` workflow (triggered by `notifications.testSendPush`, which until now had no workflow).
- `team-invitation` email when an Owner/Admin adds a member by email, on the generic `app` email layout; a team with its own host is linked there, under its own app name. At most 30 adds per inviter per hour and 5 invitation emails per address per day (Redis; the per-address limit fails closed).
- `queueNotification()` and the pg-tbus task `notification_dispatch`; `emailSubscriberId` in `notifications.utils.ts`.

- `devices` table, `sessions.device_key` and `users.asks` (migration `0014_devices`; live `push_devices` rows copied as `legacy-<id>`).
- The `app_device` cookie and the `x-device-id` header name the device; `devices.report`, `devices.recordInstallTry`, `devices.pushOff`, `devices.here`; `me.asks`, `me.recordAsk`.

- Super-admin router over oRPC at `/api/super-admin` (`super_admin_rpc.handler.ts`) for the console; `listTeams`, `getTeam`, `listUsers`, `revokeUserSessions`, `auditList`; `ping` returns the operator's name.
- `operator_audit_log` (migration `0012`) and `withOperatorAudit`: every super-admin change is recorded with the operator, before and after, reason and client IP, in the same transaction as the change.
- `TRUSTED_PROXY_COUNT`: trusted proxy hops counted from the right of X-Forwarded-For (0 = socket address).
- `auth:encrypt-tokens` script: encrypts provider tokens stored before encryption was on.
- Webhook bodies carry `X-Webhook-Signature` when a webhook secret is configured.

- `assertNotLastOwner(teamId, memberId)`: the last-Owner rule as one function.
- `teams_api.writes_as_team_member_id`: the team member an API key's journal entries are written as.
- Redis 8 as a required service (`REDIS_URL`): `configs/redis.config.ts` (`getRedis`, `closeRedis`), `utils/redis.utils.ts` (`getRedisStatus`, `redisReady`); `ioredis`. Compose (`redis` service in `docker-compose.dev.yml` and `docker-compose.prod.yml`) and CI run one.
- `/health` reports `redis: "ok" | "down"`.
- `createRateLimitMiddleware` takes an async `bucketFn` and a `failClosed` option.
- `DB_SSL` (`disable` | `require` | `verify-full`) and `DB_SSL_CA` for a managed Postgres, used by the app pool, migrations and pg-tbus.
- `parseEnv` (exported from `configs/env.config.ts`) with tests.
- Startup line `Sentry: on (…)` / `Sentry: off (…)` on every boot.
- Branding columns on `teams_app` (migration `0013_team_branding`).
- `teams.updateTeam`, public `teams.getBrandingBySlug`, super-admin `assignTeamSlug`.
- `GET /api/tenant/manifest.webmanifest`: a team's own manifest, with the shared app's install pictures (`screenshots`) and, without an uploaded icon, the maskable icon.
- `TENANT_ROOT_DOMAIN`, `AUTH_COOKIE_PREFIX`.
- Team-host origins are accepted by CORS and better-auth.
- The active-team gate accepts the team whose own host sent the request, without moving the user's active team.

### Changed
- Sentry 11 (`@sentry/node`, `@sentry/profiling-node` 11.12.0) owns the spans: `otel.sdk.ts` is one `Sentry.init` with `enableOpenTelemetrySetup: true` (oRPC's spans arrive through `ORPCInstrumentation`), an explicit `dataCollection` (header values only for `accept`, `content-type`, `content-length`, `user-agent`; no cookies, bodies, query strings, user info, database query data or local variables) and a `beforeSendSpan` for streamed spans (route-shaped names and URLs, no bound SQL values, client addresses or Redis command arguments). Health checks are ignored before a span starts (`ignoreIncomingRequests`); database and Redis work outside a request is not sampled. Shutdown calls `Sentry.close` (`closeBackendErrorTracking`). The boot line says `Sentry: on` only when a DSN is set. A request carrying only W3C `traceparent` continues that trace (Sentry 11 reads `sentry-trace` alone); outbound requests keep sending `traceparent`. The application's own spans are made through `@opentelemetry/api`, never `Sentry.startSpan` (see `AGENTS.md`, ADR-B17).
- Better Auth 1.7.25 with its OAuth provider. Migration `0017_oauth_provider_resources` adds the provider's client columns (`application_type`, keys, back-channel logout, machine scopes), the token columns (resources, authorization code, rotation, `revoked`) and the tables `oauth_resources`, `oauth_client_resources`, `oauth_client_assertions`; existing clients get `application_type` and, when public, `token_endpoint_auth_method = 'none'`. `oauth_clients.public` and `type` are no longer read and go in a later release.
- Tokens are issued for the MCP resource through the provider's `resources` (it seeds `oauth_resources` at boot); `principalFromBearer` also refuses a revoked token and one naming another server. Registration goes through the provider's `registerOAuthClient`; over HTTP its own endpoint takes public clients only, and a loopback `http` redirect URI registers a native client.
- `@novu/api` 3, dotenv 18, Vitest 5, ioredis 6 (the client keeps RESP2: `protocol: 2`), and firebase-admin 14 through its modular entry points (`firebase-admin/app`, `firebase-admin/messaging`).
- The Orchid adapter returns affected-row counts from `updateMany`, implements `consumeOne` and `incrementOne`, and hands Better Auth `Date`s for date fields.

- `LOG_PRETTY`, `GOOGLE_APPLICATION_CREDENTIALS`, `GRACEFUL_SHUTDOWN_TIMEOUT` and `AGENT_TASK_TIMEOUT` are read through the env schema, not `process.env`.
- `.env.example` lists every schema key and passes the schema as committed (the Docker build boots on it).

- `rpcProtectedProcedure` refuses an account scheduled for deletion (`403 ACCOUNT_DELETION_PENDING`); `rpcSessionProcedure` is the session-only layer. `rpcSensitiveProcedure` requires a session row under 10 minutes old (`403 REAUTH_REQUIRED`).
- `teams.deleteTeam` takes `{ teamId }`, works on any team the caller owns, soft-deletes every membership and moves members off it; `addTeamMember` refuses a personal team; an account scheduled for deletion claims no invitation.
- `teams_app.created_by_user_id` is nullable with `ON DELETE SET NULL`.
- A connected app acts for no account scheduled for deletion; reminders skip such accounts.

- `triggerNotification` drops empty strings and nulls from the payload so templates test optional fields with `{% if payload.x %}`; its error log no longer carries an invitee's address.
- `user-created`, `user-reminder` and `journal-entry-created` rewritten as Liquid templates; same wording.
- `teams.addTeamMember` refuses adding yourself (409).

- `notifications.registerDevice` / `revokeDevice`, the nightly FCM reconcile and the silent-sync cron work on `devices`.

- The client address is decided once per request from the counted proxy chain and stamped into `x-client-ip`.
- Every authenticated call is charged to the `app:user` limit once; `createTeam` is limited to 10 per hour; public and pre-auth OpenAPI calls are limited per address.
- Request bodies are limited (64 KiB auth, 10 MiB app RPC and mobile, 1 MiB elsewhere).
- Uploaded objects live under `<team>/<uploader>/`.
- The session-security middleware logs an address change instead of refusing it, and no longer has a fingerprint check.
- Better Auth telemetry is off.
- `/` and `/health` answer `status`, `timestamp` and `redis` outside development.

- `teams.addTeamMember` always creates a pending invitation (no immediate join, no account lookup) and accepts only the roles Admin and Member; 30 invitations per inviter per hour.
- Team refusals (`removeTeamMember`, `updateMemberRole`, `deleteTeam`) are typed 400/403/404/409 instead of 500.
- `journalEntries.getAll` / `getByUser` embed the author as `{ id, name, image }`.
- The OpenAPI journal `create-request` no longer takes `data.authorUserId`; it writes as the key's configured team member, into that team.
- `team_members`, `journal_entries` and `files` refuse a query without a team request context unless it lifts the scope.
- Rate limits are a token bucket in Redis (one Lua script, keys `rl:<bucket key>`), replacing the Postgres optimistic-lock bucket; limits, windows and 429 responses are unchanged. When Redis is down, limits let requests through.
- A blank env value now means unset for every variable (an empty `LOG_LEVEL` no longer stops the boot; empty Sentry sample rates no longer mean 0).
- The pg-tbus queue is named by `events/queue_names.ts` (`API_QUEUE = "connected-repo-backend"`), no longer by `OTEL_SERVICE_NAME`. Deployments that ran with another `OTEL_SERVICE_NAME` must set `API_QUEUE` to it or drain the queue before deploying.
- Postgres connections stay warm: idle connections live 5 minutes, up to 8 kept, TCP keep-alive. `yarn db seed` closes the pool when it is done.
- Table classes declare every index the migrations built; `files` gains `files_table_name_table_id_idx`. `openapi_pretty.json` regenerated; CI checks it (`check:openapi`).
- Validation errors name the first failing field in `message`; uncaught non-database errors carry their message outside production (production answers a fixed sentence, the trace id is in `x-trace-id`); unknown oRPC codes keep their 4xx status; 4xx are logged as warnings.
- The Better Auth handler no longer returns a thrown error's text in production.
- A failing cron is reported to Sentry.
- Sentry receives the user id only (no email, phone, name); URLs lose their query and fragment; health checks and the Sentry tunnel are never traced; profiling uses `profileSessionSampleRate` / `profileLifecycle`.
- Better Auth's burst limiter is off when `NODE_ENV=test`.
- Header-less requests read as `127.0.0.1` outside production and staging.
- Cross-subdomain cookies also apply when `NODE_ENV=staging`.

### Deprecated
- `push_devices` is no longer read or written; it is dropped in the next release.

- The `rate_limits` table and `RateLimitTable` are no longer used; a later release drops them.

### Fixed
- The runtime image copies the backend's unhoisted dependencies (`apps/backend/node_modules`).

- A journal entry deleted outside a team request took the tenant scope with it and threw; its attachments are now found by the entry ids alone.
- Graceful shutdown stops the silent-sync cron.

- The journal fan-out compared the ULID team id as a `uuid`, so the task failed on every run and no teammate was told about a new entry.

- A new session records the browser, OS and device its user agent describes (the columns existed and were never filled).

- `me.profile` lists the caller's teams through an explicit membership query and returns reminder times as `HH:mm` (it failed its output validation).
- "Active team id mismatch" right after a team switch: the active-team gate re-reads the user row when Better Auth's cached cookie disagrees with `x-team-id`.
- Presigned PUTs no longer sign a CRC32 of an empty body, which made real uploads fail the checksum.
- dotenv no longer prints its banner on every start.
- Native Google sign-in: an id token from the iOS or Android app is verified against that app's client id (the old swap edited a property better-auth never reads). The dead web-Apple secret branch is removed.
- API product: `subscriptions.team_api_id`, `api_product_request_logs.team_api_id` and `pg_tbus_task_log.team_api_id` are `varchar(26)` like the `teams_api` ULID they name (as `uuid`, every write failed); `subscriptions.active` applies its `apiProductSku` filter; a SKU the key may not buy is a 403.

### Removed
- `OTEL_TRACE_EXPORTER_URL` and the OpenTelemetry SDK behind it (`NodeSDK`, the OTLP exporter, the HTTP and Postgres instrumentations, the composite propagator, `@sentry/opentelemetry`); `flushBackendErrorTracking` (replaced by `closeBackendErrorTracking`).
- `SESSION_SECRET`, `INTERNAL_API_SECRET` and `DB_SCHEMA` from the env schema (never read).

- `@novu/framework` (and `zod-to-json-schema`, which only it used), the `/api/novu` bridge (`novu.handler.ts`), `yarn novu:sync`, `scripts/deploy_novu_sync.sh` and the `npx novu@latest sync` spawned at every boot.

- The Better Auth phone-number plugin (phone-code sign-in and its routes).

### Security
- `teams.addTeamMember`'s invitation email is the same whether or not the address has an account and goes to the address's own subscriber, so neither the response, the member list nor the email reveals an account.
- Invitation emails are rate-limited per inviter and per address.

- `/super-admin/` (OpenAPI) requires `x-csrf-token: orpc` in production and staging, as `/api/super-admin` does.
- X-Forwarded-For and X-Real-IP no longer decide the client address (API-key IP allowlist, limits, session IP).
- Credentials, tokens, cookies and API keys are redacted from logs and Sentry breadcrumbs.
- SVG and other active content types are refused for upload; a member can no longer overwrite a teammate's object or point a file at another object.
- A production or staging boot refuses the example `BETTER_AUTH_SECRET`.
- Google/Apple tokens are encrypted at rest; the bearer plugin requires signed tokens; bearer requests with cookies need the CSRF header.
- A signed-out or revoked session is refused at once instead of after up to five minutes.
- Webhook connections are checked against the block list at connect time and never use a proxy.
- Backend responses carry `nosniff`, `no-referrer` and `X-Frame-Options: DENY`; auth responses are `no-store`.
- The API reference pages and their specs are not served in production.

- Email + password sign-up and sign-in work only under `NODE_ENV=test`.
- Phone codes are no longer generated or written to the log.
- Pending invitations are claimed only by a verified email or phone; a Google/Apple sign-in to an address someone registered without proving it removes that registration's password and sessions.
- The super-admin allowlist requires a verified email or phone.
- An Admin can no longer add an Owner or remove an Admin; a team always keeps an Owner; the account a personal team belongs to cannot be removed or demoted.
- `files.create` can no longer rewrite or read another member's file; no create path accepts a file URL; stored non-http(s) URLs are cleared by a migration; a team logo must be on the app's storage.
- Only the host of a live team is trusted besides `ALLOWED_ORIGINS` (https, default port in production); other subdomains of the root, nested and reserved labels are refused. The super-admin API never accepts a team host.
- The backend refuses to start when `S3_PUBLIC_URL` is under `TENANT_ROOT_DOMAIN`.
- A team's logo and app icon must be pictures on the app's own storage.
- Assigning a team's subdomain is recorded in the operator audit trail.

## [1.1.0] - 2026-07-03

### Added

- Same-origin reverse proxy support: oRPC routes relocated under `/api/user-app`, with a new `user_app` request handler.
- User-created Novu workflow (`user_created.workflow.ts`) and deployment sync script (`scripts/deploy_novu_sync.sh`); Novu workflows now sync automatically on boot.
- `dayjs` dependency.

### Changed

- Improved RPC URL resolution.
- CSRF rejection logs now normalize header values to strings; CSRF and healthcheck error logging is more informative.
