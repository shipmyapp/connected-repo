# Frontend Agent Guidelines (AGENTS.md)

## 1. Blueprint
**Intent**: Offline-capable PWA with worker-isolated storage and pull-based delta sync.
**Core Stack**: React 19, Vite 8, React Router 8, TanStack Query + oRPC, Dexie.js
(per-user), Comlink workers, MUI, Better Auth, Sentry 11.

**Key Architectures**:
- **Two dedicated workers** (see `src/worker/AGENTS.md`):
  - `DataWorker` — per-user Dexie DB + `SyncOrchestrator` + `FileUploadWorker`.
  - `MediaWorker` — stateless thumbnail generation; it never persists or uploads (CDN uploads are the DataWorker's `FileUploadWorker`).
  Both exposed to the main thread via Comlink (`getDataProxy()`, `getMediaProxy()`).
- **Pull-based delta sync**: two-cursor pull-delta per table, push-creates for the
  offline queue. No SSE, no long-lived socket.
- **Per-user Dexie DB**: `dbNameFor(userId)` — signing in as a different user on
  the same device drops the previous user's DB.
- **Active team = header + worker cache**: the ORPC client stamps `x-team-id` from
  a main-thread cache; the DataWorker and MediaWorker each keep their own copy
  seeded by the main thread on spawn / team switch.
- **Sign-in** (`modules/auth/`, root ADR-020): Google and `components/EmailPasswordForm.tsx` (sign in, create a login, forgot password; error words in `lib/password-errors.ts`) on `/auth/login`; `/auth/reset-password` (`pages/ResetPassword.page.tsx`) and `/auth/verified` land the emailed links. The installed app on an Apple device says on the sign-in page that it keeps its own sign-in (`getDeviceEnv().keepsOwnSignIn`).
- **The device** (`lib/device/`): `device-env.ts` is the one detector; `use-device-report.ts` (`useDeviceReport` in `WorkspaceProvider`: on start, back at the front after an hour, on a permission change, on reconnect, when the browser learns of the install; the push address rides the same report) deduplicates in memory and keeps nothing on the device; `use-device-here.ts` reads `devices.here` (own query key) for the Install card, the install offer (`components/pwa/install-record.ts`), the asks and `isPushEnabledOnThisDevice`. The server sets the device cookie; the client never sees it. Asks: `lib/asks/asks.store.ts` (`mayAskNow`, `record`). The only device-related localStorage key is `push.optedOut.<userId>`.
- **One manifest link**: the PWA plugin writes the page's `<link rel="manifest">`; `index.html` has none of its own. A team's host points it at the team's manifest with `linkManifest` (`tenant/tenant.manifest.ts`). What both manifests say alike (display, `handle_links`, `launch_handler`, categories, lang) is `APP_MANIFEST_COMMON` in `@connected-repo/zod-schemas/app_manifest`, read by `vite.config.ts` and the backend's `buildTenantManifest`.

---

## 2. Decision Records
| ID | Title | Status | Description |
|---|---|---|---|
| [ADR-F01] | Comlink proxies | Accepted | Main thread only talks to workers via `getDataProxy()` / `getMediaProxy()`. |
| [ADR-F02] | Per-user Dexie DB | Accepted | `dbNameFor(userId)`; other users' DBs are dropped on user switch. |
| [ADR-F03] | Pull-delta sync (no SSE) | Accepted | Triggers: 120s interval + `visibilitychange` + `focus` + `online` + post-write kicks + FCM silent-push wake. Cycles are throttled to a 2-minute window unless `force: true`. |
| [ADR-F04] | Wave-1 anchor | Accepted | `teams.pullBundles` mints `topLevelSyncedAt`; downstream waves echo it back for a consistent snapshot. |
| [ADR-F05] | Active team header + worker cache | Accepted | Header cache and worker caches flip in lockstep — desync causes "Active team id mismatch." |
| [ADR-F06] | OPFS-backed file uploads | Accepted | Blobs live in OPFS; `FileUploadWorker` drives the CDN pipeline off OPFS paths. |
| [ADR-F07] | Theme on the account | Accepted | Light / Dark / System is `users.theme_setting`, written by `useSaveThemeSetting` through `authClient.updateUser` (better-auth refreshes its cookie) and patched into the offline auth cache; `AppLayout` applies the loader's value. `ThemeContext`'s setters are stable: an effect that depends on them must not re-run after every theme change. Toasts take `actualMode`, never the setting. |
| [ADR-F08] | Destructive acts are confirmed | Accepted | Every act that deletes or removes asks first through `ConfirmDialog` (`@connected-repo/ui-mui/components/ConfirmDialog`): Cancel left, the act red and named for what it does, no dismissal while it runs. |
| [ADR-F09] | Dialogs are drawers | Accepted | The theme docks every MUI `Dialog` to the bottom on phones and the right edge from `md`; write a new dialog as `AppDialog` (`@connected-repo/ui-mui/components/AppDialog`, ui-mui ADR-U11): a dialog with fields passes `isDirty` (RHF: `formState.isDirty`) so the close button, the backdrop, Escape and Back ask "Discard what you typed?"; an act that runs passes `pending`. A form on a page of its own does not ask. Fields type at 16 px on touch screens (no iOS zoom); pinch-zoom stays. |
| [ADR-F10] | Errors have pages | Accepted | `AppErrorBoundary` (ui-mui) is the top-level net and never calls `useRouteError()`; route errors render `ErrorScreen` via `components/error_fallback.tsx`. Neither just reloads: both offer `RecoveryActions` (Try again takes a new version first; Reset app), a 404 its link (root ADR-056). A page restored from the back/forward cache reloads (`pageshow` in `main.tsx`). |
| [ADR-F11] | Times read relative | Accepted | Past and planned times show through `<When at={ms} />` ("5 min ago", one shared ticker, the exact time on hover); positions inside a recording stay exact. |
| [ADR-F12] | Back closes what it opened | Accepted | Every dialog or sheet without an address of its own closes on Back: `AppDialog` and `ConfirmDialog` do it; any other overlay calls `useBackCloses(open, onClose)` (`@connected-repo/ui-mui/utils/use_back_closes`; `ConfirmDialog` does it for you). While open it holds one same-URL history entry; Back pops it and closes the overlay (React Router re-runs the matched loaders: one session read online, the cached user offline). |
| [ADR-F13] | The profile page is the account hub | Accepted | The avatar is a plain link to `/profile`; there is no account menu. Teams are listed, switched and created only in `modules/teams/components/TeamsCard.tsx` on the profile page; the navbars show the active team's name as text. Sign out, theme and per-device settings are profile cards. |
| [ADR-F14] | Leave history clean around sign-in | Accepted | Sign-in (test mode and email + password) and sign-out navigate with `location.replace`, so Back never returns to the page just left; signing out tells every other tab of the browser (BroadcastChannel `app-session`, `followSignOutInOtherTabs`), which leaves for the sign-in page too; a failed sign-in start is shown under the button and sent to Sentry; test-only fixtures are imported dynamically inside the test branch. |
| [ADR-F15] | Install offer | Accepted | Offer at most once a visit, 48 h after last shown/closed, never offline, never on `/auth`, `/oauth`, `/account/deletion-pending` or `/legal`, never while typing or while a dialog or drawer is open (`components/pwa/install-quiet.ts`); a tap on Install always shows it. Right after a permission is allowed in a browser where the app installs, one toast confirms it with Install (`lib/permissions/install-after.tsx`, `offerInstallAfterGrant`): it counts as the visit's install offer. Which comes first, install or the permission, is `lib/permissions/permission-path.ts` (an iPhone outside the app installs first for push). `components/pwa/install-record.ts` is the only place that decides (a local record today; a per-device record can replace its body behind the same exports). Words in `components/pwa/install.copy.ts`; the app's name and icon from `useTenant().brand`; pictures from `@connected-repo/zod-schemas/install_pictures` (one size per form factor), drawn by `scripts/install-shots.mjs`; icons by `scripts/generate-icons.mjs`. Both sheets call `useBackCloses`. Android installs from Chrome only: other Android browsers are sent to Chrome. |
| [ADR-F16] | Sentry collects by allow list | Accepted | `src/instrumentation.ts` passes `FRONTEND_DATA_COLLECTION` and the `scrubSpan` / `scrubEvent` / `scrubBreadcrumb` hooks from `utils/sentry_scrub.ts` (tested there): the user by id only (`setSentryUser`), no IP, cookies, headers, bodies or query strings; URLs route-shaped in events, spans and breadcrumbs; an unresolved page load is named after the page's shape. Logs are `console.warn`/`console.error` through `consoleLoggingIntegration`. Replays mask all text, inputs and media. Traces propagate only to our own API (`tracePropagationTargets`). Root ADR-055. |
| [ADR-F17] | New versions go in at a safe moment | Accepted | `lib/app-update/app-update.ts` (root ADR-056) is the only place that takes a new version or reloads to one: every "reload" calls `reloadToLatest()`, never `location.reload()` alone (an installed app would get the same old build back). `isMidTask()` decides when a downloaded version may go in on its own, so every form opens as a dialog or drawer (`aria-modal`) or its fields hold what was typed; a new kind of work a reload would interrupt (like the team switch or an upload) adds its own check there, with a test in `app-update.test.ts`. Something pinned to the top of the screen sits at `top: TOP_INSET`, a full-height layout is `calc(100vh - ${TOP_INSET})` (`components/layout/top-inset.ts`), so the update strip pushes the page down instead of covering it. |
| [ADR-F18] | Pull to refresh; fields above the keyboard | Accepted | In the installed app on a touch screen (`getDeviceEnv().isStandalone`), a pull down at the top of the page refreshes through `components/layout/AppPullToRefresh.tsx` (ui-mui `PullToRefresh`): a forced DataWorker cycle (`requestSyncNow`, the existing proxy) and `refetchQueries({ type: "active" })`, never `location.reload()`. Never from inside or under an open dialog or drawer, never for a sideways swipe or a box scrolled down; a fixed indicator, still under reduced motion. `hooks/use-focused-field-visible.ts` (RootLayout) scrolls the focused field above a phone keyboard, and `AppDialog` raises a drawer by `--keyboard-inset`; the shell never moves (`AppLayout`'s note). Not tried on an iPhone yet. From Kosh becceac. |

---

## 3. Technical Guidelines

### Module Structure
```
src/
├── modules/<module>/
│   ├── pages/
│   ├── <module>.router.tsx
│   └── worker/<module>.db.ts   # Dexie adapter, imported by DataWorker
├── worker/                     # See src/worker/AGENTS.md
│   ├── data.worker.ts, media.worker.ts
│   ├── worker.proxy.ts, worker.context.ts
│   ├── db/, cdn/, sync/, utils/
└── utils/
    ├── sync-triggers.ts        # main-thread trigger installer
    ├── active_team_header.client.ts
    └── orpc.client.ts
```

### Worker Access (proxy pattern)
```ts
import { getDataProxy } from "@frontend/worker/worker.proxy";
const entry = await (await getDataProxy()).journalEntriesDb.getById(id);
```
Never `new Worker()` directly outside `worker.proxy.ts`.

### Sync Triggers (main thread)
Installed by `initSyncForUser` in `src/utils/sync-triggers.ts`:
- `visibilitychange` (when tab returns to visible)
- `window` `focus`
- `window` `online`
- 120s interval (2-minute cadence; matches the worker-realm safety net)
- One eager kick right after install
- A pull down at the top of the installed app (`AppPullToRefresh`, ADR-F18) calls `requestSyncNow()` (forced)
Each trigger calls `sync.processQueue()` on the DataWorker, which is idempotent
(a concurrent trigger sets a rescan bit).

### Active-team Propagation
`setActiveTeam(teamId)` — called by the profile-page switcher — updates in lockstep:
1. `setActiveTeamIdForRequests` (main-thread header cache used by ORPC).
2. `dataProxy.sync.setActiveTeamId(...)` (DataWorker cache; triggers a sync).
3. `mediaProxy.setActiveTeamId(...)` if the media worker is already warm.
4. The cached user is patched (`patchAuthCacheUser`) and `requestFreshSession()` makes the awaited revalidation read the session past better-auth's cookie cache; the gate reopens after it.

### Team hosts (`src/tenant/`)
- `tenant.resolver.ts`: the slug from the hostname (`VITE_TENANT_ROOT_DOMAIN`); branding through `teams.getBrandingBySlug` with `context: { noTeam: true }`; localStorage cache `tenant_branding_cache:<slug>`; `sharedAppUrl()` for links back to the shared app.
- `TenantContext.tsx`: `applyDocumentBranding` is the only code touching the manifest link, `theme-color` and the icons. Install UI reads its name and icon from `useTenant().brand`, never from literals.
- `TenantGate` holds the router until branding is known (a cached copy counts: offline boot).
- `authLoader`'s `enforceTenantTeam` locks the session copy to the host's team (never `teams.setActiveTeam`) and sends a non-member to `/auth/no-access`; `tenant.lock.ts` decides whether a cached session may boot offline.
- RPC context `noTeam`: skips the seed wait and the switch gate and sends no `x-team-id`, in both realms. Use it only for public or session-only procedures.
- Dev: `VITE_TENANT_ROOT_DOMAIN=localhost` and `TENANT_ROOT_DOMAIN=localhost`, a team with a slug, then `http://<slug>.localhost:5173` in Chrome. Google sign-in cannot finish on a team host in dev (host-only cookies on localhost).

### Connected apps (ADR-045)
- `/oauth/consent` lives outside `AppLayout` (no sync start, no local database); its loader seeds the `x-team-id` header cache.
- Sign-in pages pass `oauthResumeQuery(searchParams)` into the social `callbackURL` (`modules/auth/lib/pending-oauth.ts`); `modules/auth/lib/sign-in-target.ts` says where every door lands (a team host, an authorize request, else `/dashboard`). The authorize endpoint is on the API's origin, so resume with a document navigation (`redirectDocument` / `window.location`), never the router.
- The consent page navigates only through `consentRedirectTarget` (the request's own redirect URI), on Connect and on Cancel.
- Do not install the provider's `oauthProviderClient()` plugin as well: one resume path.

### Notifications (root ADR-059)
- The profile's Notifications card (`components/notifications/NotificationSettings.tsx`): push on this device (`usePushToggle`), one Email switch and the link to `/profile/notifications` (`NotificationChoicesRows`), the other devices with their push state (`DevicesPushList`, `devices.list`), reminder times.
- `/profile/notifications` (`pages/NotificationPreferences.page.tsx`): each kind × channel, one set per account. Online only (`useNotificationPreferences`, `lib/notifications/`): offline it says so and changes nothing. What a switch shows and "Get notified"'s next way are pure in `lib/notifications/notification_prefs.ts` (tested there); a new kind adds its `KIND_COPY` line.
- `GetNotified` (where a person waits on teammates: the journal list) offers the next way they lack. Its push offer is the push ask of the ladder (`mayAskNow("push")`, marked shown, Not now snoozes; ADR-043), so it and the dashboard's `NotificationBanner` never both ask in one visit.

### Account lifecycle (root ADR-046 to ADR-049)
- `wipeAllLocalData()` (`utils/local_data_wipe.ts`) is the only full wipe besides the user switch in `initDb`. A main-thread 401 signs out with `clear-cache`. `/account/deletion-pending` and `/legal/accept` sit outside `AppLayout` (no sync; `utils/session_only.loader.ts`); `authLoader` sends an account there through `accountGateRedirect` (`utils/account_gate.ts`).
- Signed out and online, `authLoader` and the sign-in page ask `account.localDataErasure` whether an account that used this device was deleted, and wipe if so.
- Profile cards above "Sign out": `SessionsCard` ("Where you're signed in") and `AccountDataCard` (download, delete) in `components/account/`; leave/delete team on the Teams card rows (`TeamRowActions`). A `REAUTH_REQUIRED` refusal opens `ReauthDialog`: with Google or Apple it signs in again and returns to `/profile?resume=…`; with a password (`credential`) it asks for it and carries on in place (`onSignedIn`).
- Signing in during the grace period cancels the deletion on the server; `authLoader` reads once past the cookie cache when its copy says pending (`utils/deletion_cancelled.ts`) and says "Your account deletion was cancelled" once.

### App updates (root ADR-056, ADR-F17)
- `lib/app-update/app-update.ts`: `startUpdateChecks` and `followNewVersion` (from `pwa-init.ts`, which also stops vite-plugin-pwa reloading on its own), `listenForStaleChunks` and `onUpdateRequired(requireUpdate)` first in `main.tsx`. Guards in `sessionStorage` (`app.update.*`): one automatic reload per two minutes per tab, then the strip's Update or the Update needed screen.
- `isMidTask()`: an open `aria-modal`, a focused or typed field, `switchGate` closed, or the DataWorker busy (`isRunning` and `uploadsInFlight` on `SYNC_ENGINE_STATE_CHANNEL`).
- Every user-app request carries `x-app-build` (`APP_BUILT_AT`, `utils/app_version.ts`, the vite `define` `__APP_BUILT_AT__`). A 426 `UPDATE_REQUIRED` is announced on `utils/update_required.channel.ts` (from the page or a worker; only a context on the same build acts on it); the refused context stops its sync cycles and uploads (`isUpdateRequired()`), and an upload refused that way keeps its tries.
- UI: `components/pwa/UpdateBanner.tsx` (root layout, also on the sign-in pages), `UpdateRequiredScreen.tsx` (App.tsx, outside the router), `RecoveryActions.tsx` (passed into ui-mui's `ErrorScreen actions` and `AppErrorBoundary fallbackActions`).
- `resetApp()` and `/reset` (`public/reset.html` + `reset.js`, nginx `no-store`, out of the precache and the SW navigation route) clear service workers and Cache Storage only; never IndexedDB, OPFS, localStorage or cookies.

### Env and the production image
- A new `VITE_*` key goes in: the env schema (`utils/env_validator.zod.utils.ts`), `.env.example`, `apps/frontend/Dockerfile` (`ARG` + `ENV`), `docker-compose.prod.yml` build args, `deploy/dokploy/frontend.build-args` and both `deploy/*.env.example`. `yarn check:deploy` fails on a missing one. It is public: it ends up in the bundle.
- nginx (`nginx.conf.template`, `nginx.security-headers.inc.template`) sends a report-only CSP: a new third-party origin goes in its `connect-src` (or a deployment's `CSP_CONNECT_EXTRA`). A location with its own `add_header` must include `security-headers.inc` again. Every proxied location sends `X-Forwarded-For $remote_addr`, never `$proxy_add_x_forwarded_for` (root ADR-053).

### Navigating from an effect
- An effect that redirects (the dashboard's first-run redirect) checks the router's live state, `router.state.navigation` and `router.state.location` (`@frontend/router`), not `useNavigation()`: the router publishes its state in a transition, so a render can still show "idle" after a click has started a navigation, and a `navigate()` then replaces the person's choice.

### UI Standards
- **Design and words**: `docs/design/direction.md` and `docs/design/voice.md`. Colours, shadows, fonts and timings come from the theme (`yarn lint:design`); toasts and errors say what happened and what to do, and a failed call shows `describeError(error)`.
- **Imports**: Direct imports only (NO barrel exports).
- **Responsive**: `xs` for mobile, `md`+ for desktop. Touch targets min 44px.

### Testing
- **Unit**: `yarn workspace @connected-repo/frontend test:run`. Node by default (worker/db logic, utils); a component test starts with `// @vitest-environment jsdom` and renders through `renderWithTheme` (`src/test/render.tsx`).
- **E2E**: Playwright tests are state-dependent. Use conditional logic.
