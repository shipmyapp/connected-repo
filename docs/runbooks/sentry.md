# Sentry

Two Sentry projects: the frontend (`VITE_SENTRY_DSN`, baked into the bundle) and the backend (`SENTRY_DSN`, read at runtime). Each is off while its DSN is blank. The values are in `deploy/prod.env.example`; how they reach the images is in `deploy/README.md`.

## What the code sends

| | Frontend (`apps/frontend/src/instrumentation.ts`) | Backend (`apps/backend/src/otel.sdk.ts`) |
|---|---|---|
| Errors | every error, except network noise and extension errors (`IGNORED_ERRORS`, `denyUrls`) | every captured error |
| Traces | `VITE_SENTRY_TRACES_SAMPLE_RATE`, else 0.3; none in development | our OpenTelemetry SDK, over OTLP: `SENTRY_TRACES_SAMPLE_RATE`, else 0.1 in production and 1.0 elsewhere; a request continuing a browser trace keeps the browser's decision; health checks and the tunnel never traced; database and Redis work outside a request (crons, the pg-tbus poller) never starts a trace |
| Replays | sessions `VITE_SENTRY_REPLAYS_SESSION_SAMPLE_RATE`, else 0; on error `VITE_SENTRY_REPLAYS_ON_ERROR_SAMPLE_RATE`, else 1; text, inputs and media masked | — |
| Profiles | browser profiling during traces | while a sampled span runs (trace lifecycle), in a share `SENTRY_PROFILES_SAMPLE_RATE` of processes, else 0 |
| Environment | `VITE_SENTRY_ENV`, else the build's `NODE_ENV` | `SENTRY_ENVIRONMENT`, else `NODE_ENV` |
| Personal data | `dataCollection` (`utils/sentry_scrub.ts`): the user by id only, no IP, cookies, headers, bodies or query strings | `dataCollection`: the user by id only, no IP, cookies, bodies, query strings or database query data; header values only for `accept`, `content-type`, `content-length`, `user-agent`; bound SQL values, client addresses, query strings and Redis command arguments stripped from spans by the exporter |
| Logs | `console.warn` and `console.error` (`consoleLoggingIntegration`) | none: pino lines are breadcrumbs on errors |
| Transport | direct; the same-origin tunnel `/api/sentry-tunnel` (proxied by the frontend nginx to Sentry's ingest) only after a direct send fails while online | errors and profiles direct to the envelope endpoint; spans over OTLP/HTTP to the project's OTLP endpoint (`/api/<project>/integration/otlp/v1/traces/`, from the DSN), or `OTLP_TRACES_URL` |

URLs are grouped by shape on both sides: ULID, UUID and long numeric path segments become `:id`, and the query string is dropped, in events, spans and breadcrumbs.

## Tracing

The backend's spans are made by its own OpenTelemetry SDK (ADR-058, `apps/backend/src/otel.sdk.ts`) and sent over OTLP to the backend project's OTLP endpoint, derived from `SENTRY_DSN` (`OTLP_TRACES_URL` sends them to another OTLP/HTTP collector instead). In Sentry they appear in the backend project under Explore → Traces, and in an issue's trace; there are no transaction events. A request is one trace: the server span (`POST /api/user-app/journalEntries/create`, ids as `:id`), the oRPC procedure span under it (`orpc.<router>/<procedure>`), and the Postgres and Redis spans under that. A browser request carries `traceparent` (and `sentry-trace`), so the trace starts in the browser and the frontend's spans and the backend's sit together.

What Sentry's OTLP intake reads: the environment from the resource attribute `deployment.environment`, the release only from the span attribute `sentry.release` (stamped on every span), the SQL from `db.statement` and the route from `http.route` (copied from the newer `db.query.text` and `url.path`).

Errors are still sent by the Sentry SDK, and each carries the trace and span id of the OpenTelemetry span active when it happened (`openTelemetryIntegration`), so an issue links to its trace. Sentry itself makes and sends no span.

**Profiles** (`SENTRY_PROFILES_SAMPLE_RATE`): in a sampled process, the profiler runs while a sampled span runs and stops when none is left (`profileLifecycle: "trace"`; `sentrySpanProcessor` gives Sentry's profiler the span start and end it listens to). Profile chunks go to the envelope endpoint with the process's profiler id; each request's server span carries the same id (`sentry.profiler_id`, with `thread.id` and `thread.name`), which is how Sentry finds the profile of a span: open the span in the trace view and its Profile tab, or Explore → Profiles. That link was checked locally only (`check:sentry`); confirm once against a real project after deploying.

W3C `traceparent` (and `baggage`) is read on every request and written on every outbound one, beside `sentry-trace`; a request that brings only `sentry-trace` continues that trace too. Services instrumented with OpenTelemetry or a Sentry SDK stitch in both directions.

Portability: the backend's own spans are made through `@opentelemetry/api` (`trace.getTracer(...)`), never through `Sentry.startSpan`. Sending traces somewhere else is `OTLP_TRACES_URL` (or another exporter in `otel.sdk.ts`); the application code does not change.

## Proving what is sent

`yarn check:sentry` (CI runs it after the tests) starts the built backend against the test database with a DSN pointing at a local stand-in for Sentry, makes real requests carrying a cookie, a bearer token, an `x-api-key`, other headers, a body and a query string with marker values, and checks every OTLP export and envelope: the spans nest and arrive only over OTLP (none at the envelope endpoint), each carries the release and the `db.statement`/`http.route` copies, no marker and no client IP appears, ULIDs arrive as `:id`, health checks and an idle server send nothing, an error arrives in its request's trace, profile chunks carry the profiler id of the request spans and every sample falls inside a span, profiling follows `SENTRY_PROFILES_SAMPLE_RATE`, and `OTLP_TRACES_URL` redirects the spans. It fails if the server sends nothing. Run `yarn build` and `yarn test:db:setup` first. A change to `otel.sdk.ts` or a Sentry upgrade must keep it green.

## Environment

Backend (runtime; a change needs a restart):

| Key | Meaning |
|---|---|
| `SENTRY_DSN` | The backend project's DSN. Blank: off. |
| `SENTRY_ENVIRONMENT` | `production`, `staging`, … Blank: `NODE_ENV`. |
| `SENTRY_RELEASE` | Overrides the release name. Leave blank (see Releases). |
| `SENTRY_TRACES_SAMPLE_RATE`, `SENTRY_PROFILES_SAMPLE_RATE` | 0–1. Blank: the defaults above. The traces rate drives our OpenTelemetry sampler. |
| `OTLP_TRACES_URL` | An OTLP/HTTP traces URL (e.g. an OpenTelemetry Collector's `/v1/traces`) to send spans to instead of Sentry. Blank: Sentry's OTLP endpoint for `SENTRY_DSN`; with no DSN either, tracing is off. |

Frontend (build args; a change needs a redeploy):

| Key | Meaning |
|---|---|
| `VITE_SENTRY_DSN` | The frontend project's DSN. Blank: off. The frontend nginx also reads it (as `SENTRY_DSN`) for the tunnel and the CSP's report-uri. |
| `VITE_SENTRY_ENV` | `production`, `staging`, … |
| `VITE_SENTRY_ORG`, `VITE_SENTRY_PROJECT` | Where source maps are uploaded. |
| `VITE_SENTRY_AUTH_TOKEN` | A **build secret** (compose `secrets:`, Dokploy Build-time Secrets), never a build arg. Blank: no source-map upload. |
| `VITE_SENTRY_TRACES_SAMPLE_RATE`, `VITE_SENTRY_REPLAYS_SESSION_SAMPLE_RATE`, `VITE_SENTRY_REPLAYS_ON_ERROR_SAMPLE_RATE` | 0–1. Blank: the defaults above. |

## Releases

Each deploy is its own release, named after the commit the image was built from:

- Frontend: `${VITE_OTEL_SERVICE_NAME}@<short commit>`. The Docker build reads the commit from `.git` in the build context (`.build-sha`) and, with the auth token set, uploads the source maps for that release (`SENTRY_UPLOAD_SOURCEMAPS`, passed through by `turbo.json`'s `passThroughEnv`). A local `yarn build` never uploads.
- Backend: `${OTEL_SERVICE_NAME}@<short commit>`, from the image's `apps/backend/.build-sha`. `SENTRY_RELEASE` overrides it.

A build without `.git` (a tarball) falls back to the package version for both. The backend prints `Sentry: on (environment …, release …)` or `Sentry: off`, and `Traces: OTLP to Sentry` (or `to OTLP_TRACES_URL`, or `Traces: off`), on every start.

## In Sentry, once, by hand

- **Self-hosted Sentry**: 26.4.2 or later (Sentry 11 SDKs).

- **Settings → Projects → each → Inbound Filters**: on for browser extensions, localhost, legacy browsers and web crawlers. Filtered events do not count.
- **Settings → Subscription → Spike protection**: on, so one runaway loop cannot spend the month.
- **Settings → Security & Privacy**: Data Scrubber and "Use default scrubbers" on; "Prevent storing of IP addresses" on.
- **Alerts**: an issue alert for new issues (high priority) to email.
- **Security Headers**: CSP reports from the report-only policy arrive under the frontend project's Issues as `csp` events. Enforce the policy once they are clean (`CSP_ENFORCE=true`; the policy is in `apps/frontend/nginx.security-headers.inc.template`).
