# What came back from MyPropInfo and Kosh (December 2026)

MyPropInfo (MPI) and Kosh were forked from this template and have moved a long way from it. This review went through every commit in both repositories since the fork:

- MPI: 186 commits since 2026-11-16, plus the earlier history back to the fork.
- Kosh: 57 commits from July to November 2026, plus 58 commits from 2026-12-05 to 2026-12-07.

Each change was checked against this template's code, not only its docs, and given a verdict:

- **Copied**: ported here, adapted where the template differs (offline-first, teams, ADR-055).
- **Already here**: the template has it, or has something equal or better.
- **Not copied**: product-only, or the template deliberately decided otherwise. The reason is given.
- **Deferred**: worth having, but not now. The reason is given.

Product commits (properties, maps, credits, brokers, ledgers, dividends, research notes) are grouped at the end and are not copied.

## Copied

| What | From | Where it landed |
|---|---|---|
| OAuth machine endpoints (`/api/auth/oauth2/token`, `introspect`, `revoke`, `register`) carry no device cookie. With one, Better Auth demanded an Origin header and refused every connected app's token exchange and refresh with 403. | MPI b4c2a19e | `isOAuthServerCall`, `applyDeviceCookie`, `main.handler.ts`. The tests now run the Origin check (`disableOriginCheck: false`), with a token exchange through the whole dispatcher. |
| ChatGPT can connect: a Client ID Metadata Document may use `private_key_jwt` with a `jwks_uri` on its own origin. | MPI cff58c75 | `client_metadata_document.user_mcp.service.ts`, test with ChatGPT's document shape, connected-apps runbook. |
| Error boundary fixes:<br>• oRPC's `ValidationError` is detected by class, so bad input is a 400, not a 500 in Sentry.<br>• A refusal keeps its code and data (`REAUTH_REQUIRED` + providers, `LEAVE_TEAMS_FIRST` + blockers).<br>• A missing column or table stays a 500.<br>• Replies never name tables, constraints or stored values. | Kosh fe5d5bf, ed0c706, a026ab9; MPI 3f4b66de | `utils/errorParser.ts` + tests. |
| Team stamps are runtime defaults, not `setOnCreate`. pqb 0.73 swapped a hook-set value with a runtime default's, which put a ULID in `team_id`. | Kosh 0d836e2 | `db/base_table.ts` (`stampedOnInsert`), `journal_entries`, `files`, `tenant_scope.test.ts`, backend ADR-B08 revised. |
| Toasts are read out while a dialog is open: they render in a body-level host kept free of `aria-hidden`. | Kosh d22577d | `ui-mui/feedback/AppToastContainer.tsx` + jsdom test. |
| ui-mui source extensions match the `exports` map. Eleven `.ts` files under `.tsx` patterns broke a typecheck on a fresh clone. | Kosh 8940e4f | Renamed, plus `exports_map.test.ts` and a packages/AGENTS rule. |
| No public source maps or bundle report. Maps are hidden and deleted after upload, the analyzer is opt-in (`build:analyze`), and both nginx images strip `*.map` and `.dev/`. | Kosh 977bf96 | Frontend and console `vite.config.ts` and Dockerfiles. |
| The web client no longer sends the placeholder `Authorization: Bearer token`, which stopped the device cookie being issued. | Kosh 1f80dfb | `utils/orpc.client.ts`. |
| **Builds the server serves (ADR-056)**, adapted for offline-first:<br>• `x-app-build`, `MINIMUM_APP_BUILD` answered with 426 `UPDATE_REQUIRED`, dated `COMPAT_SHIMS` + `compat.contract.test.ts`;<br>• `lib/app-update`: checks, auto-take at a safe moment (`isMidTask` also waits for the team-switch gate, DataWorker cycles and uploads), `vite:preloadError`;<br>• update strip with its own row (`--app-top-inset`), Update needed screen, `RecoveryActions`, `/reset`;<br>• a worker that gets a 426 tells the page and stops syncing;<br>• e2e. | MPI 20ed07b4, 54c30e0d, 9306bd7d, 2aec41ec, 37a2d74b, a067de2c, e58e43a3, bcb2b431; Kosh 1f80dfb, b2f40b7 | `packages/zod-schemas/src/devices/app_build.rules.ts`, `configs/compat.config.ts`, `user_app.handler.ts`, `apps/frontend/src/lib/app-update`, `components/pwa/*`, `public/reset.*`, nginx, ADR-056. |
| nginx resolves the backend and the Sentry ingest per request (`resolver` + variable `proxy_pass`). A backend that is down no longer stops the frontend and console containers from starting. | Kosh 8d39137 | Both `nginx.conf.template`s, entrypoints, Dockerfile smoke steps. |
| Every failed pg-tbus task reaches Sentry before its retry (`reportTaskFailures`). The webhook's expected HTTP and SSRF refusals are not reported. | MPI 358c2473 | `events/task_failures.ts`, `events.utils.ts`. |
| URL env errors say what they got (`must be a full URL such as …; got "…"`). | Kosh dfad44d | `configs/env.config.ts`. |
| zod runs jitless (`z.config({ jitless: true })`), first in the app, the service worker, both workers and the console, so the report-only CSP stops filling with eval-probe reports. | Kosh b4ef517; MPI 3f4b66de | `src/zod-jitless.ts`. |
| Sentry out of the first bundle: no router wrapper, and the sign-in page reports lazily. First-load JS went from 2.27 MB to 1.81 MB. The deprecated V7 router integration went with the wrapper. | MPI dea19914; Kosh 740abe5 (rename) | `router.tsx`, `instrumentation.ts`, `Login.page.tsx`. |
| CI audit gate (`yarn audit --groups dependencies --level high`, exit bits 8\|16; since Yarn 4, `yarn npm audit --environment production --severity high`). `resolutions` for `@grpc/grpc-js`, `cross-spawn` (dropped with MCP SDK v2), `websocket-driver` and `ws`; `vite-plugin-pwa` moved to devDependencies. 22 high and 4 critical advisories went to 0. | Kosh 8852797, ab26b48; MPI bb53adff | `ci.yml`, root `package.json`, AGENTS advisories note. |
| Dependabot: npm security updates as a group, plus github-actions. | MPI eb06fcb8 | `.github/dependabot.yml`. |
| Biome `noTsIgnore: "error"`. | MPI bb53adff | `biome.json`. |
| Raw-SQL guard (ADR-057): raw SQL carries `// raw-sql: <why>`; `yarn lint:sql` runs in pre-commit, pre-push and CI. The fan-out recipients query was rewritten with Orchid, and the other 41 sites carry a reason. | Kosh d7b17f9; MPI ec3b95bb, 830e15ce | `scripts/lint-raw-sql.mjs`, ADR-057. |
| Better Auth's logged errors reach Sentry (`handler: better-auth`). | MPI 3f4b66de | `auth.config.ts`. |
| A dropped network ("Load failed", "Failed to fetch", …) is a `console.warn`, not an error in Sentry Logs. | MPI 7b461e31; Kosh a026ab9 | `utils/orpc.client.ts`. |
| Connected apps follow the app: a contract test checks that every user-app procedure is wrapped by an MCP tool or listed as not for connected apps or not yet, and snapshots the wrapped procedures' fields. Runs in pre-push and `test:contract`. | MPI 76586797, c8a9aea4 | `user_mcp/mcp_surface.contract.test.ts` + snapshot, `vitest.contract.config.ts`. |
| Agent rules:<br>• code and architecture hygiene + `.claude/skills/hygiene`;<br>• errors first (Sentry sweep, `docs/sentry-triage.md`);<br>• reported bugs fixed test first;<br>• test files run side by side;<br>• no background DB work from a request;<br>• the insert-stamp rule;<br>• packages define `test:run`;<br>• `.claude/worktrees/` ignored. | Kosh de46997, 475d26e, 83fd318, ed0c706, bf670c0, b7a6233; MPI a089d513, 3f4b66de | Root, backend and packages AGENTS; `.gitignore`. |
| Sign-out in one tab signs out every tab (BroadcastChannel `app-session`). | Kosh becceac | `utils/signout.utils.ts`, `main.tsx`. |
| The top progress bar also shows during first reads and saves, with a 250 ms linger. | Kosh becceac | `components/layout/TopProgressBar.tsx`. |
| Boot splash: `index.html` paints a brandless background and loading line with its first bytes (system dark mode, reduced motion), so team hosts stay white-label. | MPI dea19914, baece55e | `apps/frontend/index.html`. |
| An upload that spends its last try reaches Sentry with its step, HTTP status, part, type and size, never the file name. | MPI 358c2473 | `worker/sync/upload_failure.report.ts`, `file_upload.worker.ts`, `worker.proxy.ts`. |
| Notifications runbook: Novu keys, email SPF/DKIM/DMARC, FCM, checklist, rotation. | MPI 3b0d54c7 | `docs/runbooks/notifications.md`. |
| The index route renders nothing (React Router warning); Back after "Keep my account" no longer returns to the deletion page. | MPI 7b461e31, 1a594298 | `router.tsx`, `DeletionPending.page.tsx`. |
| Dialogs ask "Discard what you typed?" (Keep editing / Discard) before the close button, the backdrop, Escape or Back drops what was typed; dialogs rise above a phone keyboard (`--keyboard-inset`). | Kosh becceac | ui-mui `components/AppDialog.tsx`, `utils/use_keyboard_inset.ts`, theme; wired into CreateTeamDialog, AddMemberDialog, the journal delete dialog and the console's AccountDeletionDialog; `e2e/back.spec.ts` (ui-mui ADR-U11). |
| The focused field scrolls above a phone keyboard; the shell never moves. | Kosh becceac (from MPI) | `hooks/use-focused-field-visible.ts` in RootLayout. Not tried on an iPhone. |
| Pull to refresh in the installed app, adapted: a forced DataWorker cycle (`requestSyncNow`) and the screen's queries, never a reload; never from a dialog, drawer, sideways swipe or a box scrolled down. | Kosh becceac (from MPI) | ui-mui `components/PullToRefresh.tsx` + `utils/pull_gesture.ts`; `components/layout/AppPullToRefresh.tsx`; `e2e/pull-to-refresh.spec.ts` (ADR-F18, ADR-U12). |
| The app is offered right after notifications are allowed in a browser (one toast with Install); which comes first is one rule (`permission-path.ts`). | MPI 26fa78c1 (part a); Kosh 1f80dfb | `lib/permissions/`; one line each in NotificationBanner, NotificationPermissionDialog and use-push-toggle. |
| The install offer waits while a dialog is open, and on the pages outside the app's shell. | Kosh 1f80dfb (`isBusy`); MPI and Kosh quiet paths | `components/pwa/install-quiet.ts`: `/oauth`, `/account/deletion-pending`, `/legal` (devices.here is refused on the deletion page, which read as "due"). |
| A team's own manifest says what the shared app's says: `handle_links`, `launch_handler`, `display_override`, categories, lang, and `related_applications` naming its own address. An app installed from a team's host opened links in a tab or a second window. | MPI 0d928863 (link handling) | `@connected-repo/zod-schemas/app_manifest` used by `vite.config.ts` and `buildTenantManifest`; `tenantManifestHref`. |
| Email + password sign-in in production (first listed as not copied; the owner reversed it on 2026-12-07): confirmation by email in production and staging, one-hour links, a reset ends every session, per-address and per-IP limits, password re-auth for sensitive procedures, emails through the Novu workflow `auth-email`. | Kosh 0532177 | ADR-020 and ADR-047 revised; `modules/auth/services/*`, `auth.config.ts`, `novu/workflows/auth_email.workflow.ts`, `modules/auth/components/EmailPasswordForm.tsx`, `ResetPassword.page.tsx`, `ReauthDialog.tsx`; backend tests and an e2e. |
| Signing in during the grace period cancels the deletion (first listed as not copied; the owner reversed it on 2026-12-07). Keep my account and the operator's keep/delete stay. | Kosh fed1ff6 | ADR-046 revised; `cancelDeletionOnSignIn`, the deletion gate's re-read, `utils/deletion_cancelled.ts`. |
| The installed app on an iPhone, iPad or Safari's Dock says on its sign-in page that it keeps its own sign-in. | MPI 26fa78c1 | `lib/device/device-env.ts` (`keepsOwnSignIn`), `Login.page.tsx`. |
| Signing in again (Confirm it's you) says so when Google or Apple sign-in cannot start. | MPI 1ece99fe | `ReauthDialog.tsx` + test. |

## Not copied

| What | From | Why |
|---|---|---|
| Super-admin / operator MCP for Claude sessions (read-only SQL or fixed lookups behind a token, `.mcp.json`, read-only guard script). | MPI 4c3f48a6, 92ba5936, ADR-029; Kosh 68ea02a, d7b17f9, 207f742 | The owner decided not to carry it forward ("dont carryforward to superadmin-mcp. Ignore that"). |
| `act_as_user`, `create_account` and other impersonating super-admin tools. | MPI 66f1c637, 21cfbe4a and others | Impersonation needs its own audit and consent design (ADR-033/045), and the operator MCP is not carried forward. |
| `Clear-Site-Data: "cache", "storage"` on a refused build. | MPI 65c916b8; Kosh 1f80dfb | `"storage"` wipes IndexedDB, OPFS and localStorage: unsynced offline writes, media and the offline sign-in. `/reset` clears Cache Storage and service workers only. |
| `sw/legacy-takeover.ts`. | MPI d098de0e | MPI's pre-update builds had no prompt. Template builds already post `SKIP_WAITING`. |
| Live updates over SSE with LISTEN/NOTIFY. | Kosh eedbdb5; MPI f3c5aba3, 61557be7 | ADR-F03/ADR-016: pull-delta + FCM silent sync is the offline-first core. A NOTIFY "poke" would need its own ADR. |
| Own OpenTelemetry SDK with OTLP traces to Sentry, span attribute copies, `sentry.release` stamping. | Kosh 740abe5, b36945e, 4b9eb4b | ADR-055: Sentry 11 owns tracing, with one SDK, `beforeSendSpan` scrubbing and `check:sentry`. Kosh lost trace-lifecycle profiling with its approach. Reversed on 2026-12-07 by the owner: ported as ADR-058, with trace-lifecycle profiling kept. |
| Per-job tracing (`underLock` with `Sentry.startSpan({forceTransaction})`; one transaction per bus task). | Kosh 58124e8; MPI 358c2473 | ADR-055: no `Sentry.startSpan`, and no trace outside a request. The crons already lock and report (ADR-B02/B12). Failures are copied; traces are not. |
| `underLock` helper without the tracing. | Kosh 58124e8 | Five crons with about 20 lines each. A refactor with no behaviour change; not worth the churn now. |
| Novu bridge sync, fingerprint sync, `npx novu sync`. | Kosh 27a82b3, b8d1ae1; MPI 66eb0ef4, f817332a | Ported (owner, 2026-12-07): ADR-059 supersedes ADR-044. `/api/novu`, `novu/sync_state.ts`, `novu:sync`. |
| Phone / email OTP. | MPI 401f55ab; Kosh ed0c706 | ADR-020 removed phone-code sign-in on purpose. |
| GA4 through the Google tag gateway; dead and rage clicks to GA4 and Sentry breadcrumbs; action events. | MPI d961870a, 8b67c38a, 235a29c5, 4e14e08e, 50ad4881, c68e0329, 5fce5ba1 | An analytics vendor is a per-product and legal choice (consent, privacy text). Take MPI's `lib/analytics` whole if a fork adopts GA4. |
| Pino lines to Sentry Logs; business metrics. | MPI cc1efe8f | The template sends logs as breadcrumbs by choice (Sentry runbook); the metrics are MPI's counters. |
| Monthly retention cron. | MPI 73ae71cb | It deletes MPI's own event tables; the template's privacy text promises no retention windows. |
| Super-admin allowlist read per request. | MPI 73ae71cb | No effect: `env` is parsed once at boot. |
| `TRUSTED_CLIENT_IP_HEADER`, body caps, protected rate limits, CORS without `x-team-id`. | MPI f7e67c47 | The template solved each generically (ADR-024/053 counted proxies, ADR-025). `x-team-id` is the teams model. |
| No account id crosses the edge; `select(false)` account ids. | MPI d83a0532, 8d735825 | The teams model returns member and user ids by design. |
| Credits ledger audit, idempotency key on credit adjustment. | MPI c9454d8b | No credits here. |
| Hard delete. | MPI e808ffa1 | Pull-delta sync needs tombstones. |
| Pictures kept on device, own media cache. | MPI b71bf47a, 92a143a1, a97ec3fc | The template has OPFS + MediaWorker (ADR-005/009). |
| Worker container, waiting for migrations. | MPI 51202650, 541bb5dd | ADR-016: crons and the bus run in the API process; migrations only add. |
| Workspaces → circles without `x-team-id`; families or broker accounts replacing teams; offline-first stripped. | MPI 655f175b; Kosh 88504bd, 92bc5ff, cf99220 | The opposite of the template's model. |
| A cache-mount id per app and stage. | MPI ef1f3a67 | ADR-051 deliberately uses one id for identical install stages. |
| Dockerfile scan for unresolved `require("@connected-repo/…")`. | Kosh dfad44d | The backend image's `--smoke-test` boot already fails on a missing dist. |
| Default `VITE_API_URL` to `WEBAPP_URL`. | Kosh dfad44d | Optional. It would change three env examples and `check:deploy` for a small convenience. |
| Design systems, themes, palettes, `lint-design.mjs`, the Kosh `kit`, `InfoButton`, `Banner calm`. | Kosh 7cab4de, 972af1c, c617e6e; MPI 5e379263, 8288ff62 | The palettes, the kit and the brand pieces are product. The generic direction, `lint-design.mjs` and a contrast floor were copied in the second pass (see [Design and voice](#design-and-voice-second-pass)). |
| `user-signals` skill. | MPI f52e4354 and others | Its sources and scripts are MPI's. A generic version was copied in the second pass (see [Design and voice](#design-and-voice-second-pass)). |
| Google Maps import fence, Drive, contact picker, location asks, share target. | MPI biome override, c6a06dc2, 59054a48, 0d928863 | Product features the template lacks. |
| Settings table read in one query. | MPI 2956106c | No typed settings table here. Feature flags are read rarely. |
| `secret_box.ts` (AES-GCM sealing of third-party credentials). | Kosh 4823298 | No template feature stores third-party secrets. Provider tokens use Better Auth's encryption. |
| Operator alerts through `notify()` (`source_health`, team digest). | Kosh cd10520 | Built for Kosh's market-data sources. Cron failures already go to Sentry (ADR-B12), where alert rules do the same. |
| e2e `databaseHooks` marking test sign-ups verified. | Kosh ab7bd0d | Needed only once an e2e test claims an invitation. |
| Wayfinder issue-tracker doc. | Kosh 1fe9bb4 | Tied to one repository and a third-party skill. The template has its own plan flow. |
| Messaging, "get notified" and "every push bumps the version" rules; Open/Locked rename. | MPI 30e69713, e4e42493, a067de2c, 9fb4c20d | The product voice and its words stay in MPI; the general writing rules were copied in the second pass (see [Design and voice](#design-and-voice-second-pass)). The version rule is covered by the `version-bumper` skill. |
| Every form as a modal so auto-update sees it (`FormPage`). | MPI 2aec41ec, a067de2c | Already true: every template dialog opens as a drawer (`aria-modal`), which `isMidTask` sees. |

## Deferred

| What | From | Why |
|---|---|---|
| Notification preferences per kind and channel (`users.notification_prefs`, channel choice in `queueNotification`, a settings page). | Kosh 8bd8be2 | Ported (owner, 2026-12-07) with the bridge: per-step `skip` from the channel switches `notify()` puts in the payload (ADR-059). |
| Console view of installs per person. | MPI ef003283, 8eb2a7e1 | Ported (owner, 2026-12-07): the console's Users table shows where each person has the app installed (or "Not installed") and when they last opened it installed, filters to people without an install, and opens their devices (`UserDevicesDialog`, `admin_devices.devices.service.ts`). |
| Link previews (static `og:`/`twitter:` tags, absolute `og:image` through `sub_filter`). | MPI 2334b822 | Low value. It needs a team-host-aware image. |
| Concurrent rate-limit test. | Kosh bf64c62 | ADR-016's Lua script is atomic, so this only documents it. Optional. |
| Plan format ("Ships", "Done when", status table, owner asks). | Kosh 4b68e3d | Optional improvement to the `plan-manager` skill. |
| Demo seed and screenshot script; `docs/research` convention; dated owner decisions. | MPI aef0edb7, e18eada1, AGENTS conventions | Low-value conventions. A fork can add them when it has content. |
| `NODE_USE_ENV_PROXY=1` in the `novu:*` scripts. | MPI 4ae8faa4 | The `novu-pull` skill already says to set it. |

## Already here

These were checked and need nothing:

- Report-only CSP and security headers.
- Confidential dynamic client registration.
- Better Auth 1.7 OAuth schema.
- Counted-proxy client IP, body caps, protected rate limits.
- Adapter dates; `ipAddressHeaders`.
- Warm DB pool.
- Git hooks, blocking lint and knip in CI, `workflow_dispatch`, runners pinned to ubuntu-24.04.
- Image smoke tests with `NODE_ENV=production`; one install stage for all images; cache-mount path.
- Backend release from `.build-sha`.
- Frontend Sentry privacy (masked replays, id-only user, tunnel fallback, ignored noise).
- Untraced health checks.
- Device record, asks ladder, install sheet, push taps navigating in place.
- `useBackCloses`; bfcache reload; `location.replace` after sign-in and sign-out.
- Account deletion with grace, data export, legal agreement.
- Hijack guard on social link; verified-only super-admin; HTML-escaped invite names.
- Better Auth 500s hidden in production.
- Unknown routes; `check:openapi`.
- Notification icon paths; Firebase and faker loaded lazily.
- `.env` blank-means-unset (ADR-017) and `check:deploy`.
- Queue names as constants; `dump.rdb` ignored.
- orchid-orm 1.78.

## Found in MPI, for MPI's owner

- **The device cookie lost `Secure`.** 9fb4c20d's Basic/Secure → Open/Locked rename replaced the device cookie's `Secure` attribute with `"Locked"` (`apps/backend/src/modules/devices/device_cookie.devices.middleware.ts:70`). Since 2026-11-20, `mpi_device` has gone out without `Secure` in production. The template still sends `Secure`.

## Second pass (2026-12-07)

A second reviewer walked both histories again from the fork point (template f8354b89: MPI's first commit 66b05198 has the same tree, 466 commits to cff58c75; Kosh, 122 commits to dd5c943), reading every commit's files and the diff of anything not plainly product-specific, and diffed the shared infrastructure files directly. It looked for the small fixes a first pass skims over: one-line bug fixes, timeouts, headers, cookies, cache rules, races, CI and Docker steps, pins, error paths. Items in another stream's area (tracing, auth, notifications, PWA UX, guidelines) are listed for that stream, not changed here.

| What | From | Verdict and why |
|---|---|---|
| The console's sign-in page logged a refused or failed start of Google sign-in and only gave the button back, so a tap did nothing visible. | MPI 1ece99fe | **Copied.** It now says "Google sign-in didn't start. Try again in a moment." The console gets vitest with jsdom (`apps/superadmin/vitest.config.ts`, `test:run`) and `Login.page.test.tsx`, which fails without the fix. |
| The sign-again dialog (`ReauthDialog`) calls `signIn.social` with no error handling, so a refused provider leaves the person waiting with nothing said. MPI's "Add email with Google" got a toast for the same case. | MPI 1ece99fe | **For stream auth** (`apps/frontend/src/components/account/ReauthDialog.tsx`). The user app's own sign-in page already says so. |
| Admin health checks that the bus table exists before querying it: a failing statement aborted the caller's transaction. | MPI ea9861d7 | **Already here.** No template code queries `tbus.*` tables directly. |
| Graceful shutdown stops every cron. | Kosh ad3244a | **Already here.** `graceful_shutdown.utils.ts` stops all five crons that `server.ts` starts. |
| A Bearer header that does not verify no longer falls back to the cookie while also skipping CSRF. | Kosh ab26b48 | **Already here.** `isBearerOnlyRequest` skips CSRF only with no cookie (ADR-028), on Better Auth 1.7.25. The adapter's dates (`factory.orchid_adapter.ts`) were already ported. |
| CI audit reads only the high and critical bits of yarn's exit mask. | Kosh ab26b48 | **Already here** (`ci.yml`). |
| A size of 1 in `sx` is 100% in MUI, not 1px, which made hidden labels full size. | Kosh 5949ec4 | **Already here.** No `width: 1` or `height: 1` in the template's apps or ui-mui. |
| A "behind" banner announced politely, not as an alert. | Kosh 972af1c | **Not copied.** Kosh's own `kosh/Banner`; the template has no such banner. |
| e2e sign-in waits for the session cookie, not `networkidle`. | MPI 35b0a2f6 | **Already here** (`e2e/globalSetup.ts`). |
| `__pycache__` ignored after a `.pyc` was committed. | MPI 7f4b50d0 | **Not copied.** The template has no Python. |
| Error screens take the new version before reloading; missing counts read as 0. | MPI 54c30e0d | **Already here** for the error screens (`RecoveryActions`, ADR-056). The count formatters are MPI's. |
| The install sheet releases focus before it opens and closes (the "Blocked aria-hidden" warning). | MPI efd9bbfb, 55ed6ae7 | **Already here** (`utils/install-prompt.ts` blurs the focused element). The rest of those commits is tracing and install UX. |
| Launch diagnostics (`logInfo("launch")`, following a new version). | MPI 9306bd7d | **Already here** (`lib/app-update/app-update.ts`). |
| Manifest `handle_links` and `launch_handler`. | MPI 0d928863 | **Already here** (`vite.config.ts`). The share target stays product-only. |
| Console oRPC client with the CSRF link plugin. | MPI 525421da | **Already here** (`apps/superadmin/src/utils/orpc.client.ts`). |
| Dependabot, blocking lint and knip in CI, audit gate (in the #29 merge). | MPI 2a6376f1 | **Already here.** The rest of that merge is product, formatting or rows above. |
| Image env check and smoke test run with `NODE_ENV=production`; runners pinned to ubuntu-24.04. | Kosh 02d937f, 755af89 | **Already here** (backend `Dockerfile`, `ci.yml`). |
| CSP reports through an nginx `/csp-report` location. | MPI 73ae71cb | **Not copied.** The template sends reports straight to Sentry (`CSP_REPORT_DIRECTIVE`), with no proxy hop. |
| Kosh's shared ui-mui edits outside its kit (`tokens.ts`, re-exports). | Kosh 4c9ab72, bb7567f, c617e6e, 5949ec4 | **Not copied.** Brand tokens. |

## Not verified here

- The nginx images were not built (no Docker daemon). The entrypoint snippets were run against sample `resolv.conf` and `hosts` files; CI's `check-images.sh` builds and runs them.
- Turbo strict env mode does not pass `DB_NAME` through to tests run with `turbo`. Adding it to `passThroughEnv` is suggested, not done.
- Under `vite dev`, `/reset` is reachable only as `/reset.html`. nginx serves both.

## Design and voice (second pass)

The owner asked for a second look at both apps' rules and skills, "especially around design and voice-guidelines". Every rule, guideline, skill, check and design doc in both repositories was sorted into generic and product-specific. The generic parts were rewritten for this template (teams, offline-first, team branding) rather than copied word for word.

### Copied

| What | From | Where it landed |
|---|---|---|
| Design direction: mobile first at 390px, one main action per screen, colours by role, type scale, 8px spacing, depth from the theme, states (loading, error, empty, offline, disabled), motion, accessibility, touch and safe areas. | MPI `docs/design/direction.md`; Kosh build plan §2 and ui-mui rules | `docs/design/direction.md`, linked from the root, frontend, console and ui-mui `AGENTS.md`. MPI's palette, illustrations and brand motion were left out. |
| Voice: write to the reader, true for this person now, title and button first, short plain words, sentence case, no "Oops" or "!", errors that say what happened and what to do, honest empty states, vocabulary (team, member, sign in, connected app), no trust claims the privacy text does not make, a sample cast for fixtures and screenshots. | MPI messaging rules (30e69713, e4e42493) and legal wording; Kosh `copy/` modules and fixtures rule | `docs/design/voice.md`; one rule in the root `AGENTS.md` ("Always: design and words"). |
| Design guard: no colour literal or named font outside the theme. Generalised: a literal the theme cannot reach carries `// design-literal: <why>` (like `raw-sql:`) instead of a file allowlist; generic families (`monospace`, `system-ui`) are allowed; the console is scanned; staged files in pre-commit. | Kosh `scripts/lint-design.mjs` | `scripts/lint-design.mjs`, `yarn lint:design`, pre-commit, pre-push, CI step "Design guard", ADR-U13. The template code was brought clean: six files read the theme instead (journal entry view and form, dashboard header, members list, media uploader, Num Lock alert), two carry a reason (the PDF thumbnail drawn in a worker, Google's logo). |
| Contrast floor. The stock palette failed AA: white on Bootstrap blue, green, red and teal is 3.0 to 4.0:1. The `main` colours are now darker shades of the same hues, dark-mode fills take black text, `contrastThreshold: 4.5` gives a team's own primary readable text, and a test checks every pair in both modes. | MPI direction §colour; Kosh tokens | `theme.config.tsx`, `theme.config.test.ts`, ADR-U14. |
| Words brought in line with the voice: toasts and errors in the journal, team, member, branding and connected-app screens; a failed call shows `describeError(error)` instead of the server's raw message; "workspace" becomes "team" on screen. The e2e specs that matched the old words were updated. | Both apps' voice rules | `JournalEntryDetailView`, `CreateJournalEntryForm`, `Dashboard.page`, `MembersList`, `AddMemberDialog`, `TeamSettings.page`, `CreateTeamDialog`, `TeamBrandingForm`, `WorkspaceContext`, `TenantGate.page`, `orpc.client.ts`, `ConnectedAppsCard`, ui-mui `FormErrorDisplayer`, `RhfFormProvider`; `e2e/journal-entries.spec.ts`, `e2e/tenant.spec.ts`. |
| The dashboard header used a fixed purple gradient that ignored a team's branding; it now runs from the team's primary to its dark shade. | MPI direction ("brand colour from the theme") | `Dashboard.page.tsx`. |
| Hygiene skill: a "Screens and words" check (direction, voice, guard, states, `<module>.copy.ts`, e2e words), `yarn lint:design` in Verify, folder `AGENTS.md` kept under about 30 lines. | Kosh `.claude/skills/hygiene`, Kosh root AGENTS ("aim < 30 lines") | `.claude/skills/hygiene/SKILL.md`. |
| User signals skill, generic: Sentry issues, replays and feedback; the database through a read-only role only; analytics if a fork adds it; interviews. Rules (privacy first, say n, leave out the owner's accounts, observation before diagnosis, cross-check), the run, the report's shape, a value-proposition ledger and an issues list. | MPI `.claude/skills/user-signals` (f52e4354) | `.claude/skills/user-signals/SKILL.md`. |

### Not copied

| What | From | Why |
|---|---|---|
| MPI's palette, illustration prompts, door glyphs, map style, named animations and navbar. | MPI `docs/design/direction.md` | Brand. The template's look is the team's branding over a neutral stock palette. |
| Ban on importing `@mui/material` directly in the app (only through ui-mui). | Kosh `lint-design.mjs` rule 2 | The template's ui-mui re-exports are optional, and 38 files in the two apps import MUI directly. Moving them is churn with no visible gain; the colour rule is what keeps branding working. |
| Kosh's component kit and `/kit` gallery; MPI's `/dev/ui` page. | Kosh `/kit`; MPI `/dev/ui` | Deferred: worth having once the template has more shared components than its few screens. |
| `DecisionInfo` "i" buttons with opinions left behind them. | MPI | Needs an events table and a decisions log; product research tooling. |
| `GetNotified` (offer push, then email, where a person waits). | Kosh ADR-021 | Belongs with notification preferences (deferred above). The voice keeps one line on asking for notifications. |
| The apps' own word lists (property, broker, holdings, forward…). | MPI, Kosh `copy/` | Product words. The template's vocabulary table holds its own. |
| One copy file per screen for every string (Kosh's `copy/` folder of 28 modules). | Kosh | Too heavy for the template's few screens: words stay beside their component, and a module with more than a few strings keeps them in `<module>.copy.ts` (as `install.copy.ts` already does). |
| Wayfinder issue-tracker doc. | Kosh `docs/agents/issue-tracker.md` (1fe9bb4) | Tied to one repository and a third-party skill. |
| `live-db.mjs` and `transcribe.py` beside the user-signals skill. | MPI | `live-db.mjs` goes through the operator MCP, which is not carried forward; `transcribe.py` is for MPI's Hindi and Gujarati recordings. |
| MPI's `settings.json` hook and the read-only check of the operator MCP. | MPI `scripts/check-super-admin-mcp-read-only.mjs` | The operator MCP is not carried forward. |
| Architecture HTML, help pages, PRD and launch checklist. | MPI `docs/design/architecture-*.html`, `docs/help`, `docs/PRD-v1.md` | Product documents. The template's runbooks and `AGENTS.md` cover the generic part. |
| Biome import fences (maps). | MPI `biome.json` | Product dependency. |
| "Every push bumps the version." | MPI AGENTS | Covered by the `version-bumper` skill. |

### Left as they are, for now

Places that still disagree with the new docs, left alone because another change is rewriting those files:

- `modules/auth/pages/Login.page.tsx`: its own colours (exempted in `lint-design.mjs` as not yet done) and "Authentication failed. Please try again." / "Session expired. Please try signing in again."
- `components/pwa/install-dialog.ts`: the fallback colour `#1976d2` (exempted the same way) and the "Install App" label (ADR-040).
- Notification settings, the permission dialog and the banner: "Failed to save reminder times", "Couldn't save reminder time — please try again from Profile.", "Enable notifications in your browser settings to receive push alerts."
- The theme colour in `index.html`, the manifest and `DEFAULT_APP_BRAND` (`#1976d2`) is not the theme's primary (`#0069d9`).
- Deleting a journal entry still asks to type DELETE; the voice keeps typing-to-confirm for an account or a team only.
