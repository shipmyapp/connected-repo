# UI Component Package (AGENTS.md)

## 1. Blueprint
**Intent**: Reusable Material-UI component library optimized for tree-shaking and React Hook Form (RHF) integration.
**Core Stack**: React 19, MUI 9, Emotion, MUI X Data Grid (behind `table/DataTable`), React Hook Form.

**Key Architectures**:
- **Zero Barrel Exports**: Direct path imports required (e.g., `@connected-repo/ui-mui/form/Button`) to minimize bundle size.
- **RHF Wrappers**: Pre-configured form controls with responsive margins and iOS-friendly font sizes (16px).
- **Responsive-First**: Default 44x44px touch targets; mobile/desktop breakpoints for all spacing.
- **Theme Consistency**: Centralized `ThemeProvider` for consistent colors, spacing (8px), and transitions.

---

## 2. Active Task
None (release 2.0.0). See the root `AGENTS.md`.

---

## 3. Decision Records
| ID | Title | Status | Description |
|---|---|---|---|
| [ADR-U01] | Direct Exports | Accepted | Enforce folder-level imports for tree-shaking. |
| [ADR-U02] | Skeleton-First | Accepted | Prefer MUI Skeletons over global spinners for partial loads. |
| [ADR-U03] | iOS Zoom Fix | Accepted | Force 16px font-size on mobile inputs: the theme's `MuiCssBaseline` sets every `input`, `textarea` and `select` to 16px under `(pointer: coarse)`, MUI fields and hand-built ones alike, so iOS never zooms on focus. Pinch-zoom stays allowed (no `maximum-scale`). |
| [ADR-U04] | Dialogs are drawers | Accepted | The theme docks every `Dialog` as a drawer: to the bottom of the screen below `md` (rounded top, grab handle, safe-area padding, at most 92dvh), to the right edge from `md` up (full height, as wide as the dialog's `maxWidth`: xs 480, sm 600, md 760, lg 960). `feedback/DrawerTransition` slides it in from the matching side, instantly under reduced motion. The paper is raised by `--keyboard-inset` (set by `AppDialog`, ADR-U11) so its fields stay above a phone keyboard. |
| [ADR-U05] | Peers are devDependencies too | Accepted | Every peer the package compiles against is also a devDependency at the range the apps lock, so a `turbo prune` of any one app can build it (a pruned image's `tsc` could not resolve them otherwise). |
| [ADR-U06] | Shared web pieces live here | Accepted | Anything two apps would otherwise copy — confirm dialog, relative time, error screens, toast container, `feedback/QueryState` (loading / error with Retry / empty / content for one query), `layout/PageHeader`, `table/DataTable` (MUI X Data Grid behind a `DataColumn<T>` type, so no page imports the grid library), browser helpers under `utils/` (`rpc_errors`: `describeError`, `accessStateOf`, `isAccessError`; `api_origin`: `resolveApiOrigin`) — is added here, never duplicated in an app. `utils/*` holds pure helpers and is tested with `yarn workspace @connected-repo/ui-mui test:run`. |
| [ADR-U07] | The accessibility floor is in the theme | Accepted | `sharedComponentOverrides` gives every app a 2px ring on `:focus-visible`, ends animations and transitions under `prefers-reduced-motion`, makes buttons and icon buttons 44px on touch screens (`pointer: coarse`, so desktop tables stay dense) and sets `touch-action: manipulation`. Tested in `theme/theme.config.test.ts`. |
| [ADR-U08] | Back closes overlays | Accepted | `utils/use_back_closes.ts` is the one implementation; `ConfirmDialog` and `AppDialog` call it; an overlay that is not one of them calls it with its `open` / `onClose`. |
| [ADR-U09] | Toasts stay announced under a dialog | Accepted | `feedback/AppToastContainer` portals the toasts into their own element on `<body>` (`data-app-toasts`) and removes any `aria-hidden` MUI's modal manager puts on it, so a toast said while a dialog is open is still read out. |
| [ADR-U10] | File extensions match `exports` | Accepted | A file's extension matches its folder's `types` pattern in `package.json` `exports`: `.tsx` for components, feedback, form, layout, rhf-form, table and theme; `.ts` for data-display, icons, navigation and utils. Otherwise an import resolves only through `dist/`, and a typecheck on a fresh clone (the pre-push hook) fails. |
| [ADR-U11] | A dialog asks before it drops what was typed | Accepted | `components/AppDialog` is the app dialog: the theme's drawer with a title and a 44px close button, closed by Back, `pending` blocking every dismissal. With `isDirty` (RHF: `formState.isDirty`), the close button, the backdrop, Escape and Back ask through `ConfirmDialog` "Discard what you typed?" (Keep editing / Discard; `DISCARD_COPY`); the question holds no Back entry of its own (`closesOnBack={false}`), so Back while it is up keeps editing. The dialog's own Cancel and a successful save close at once. It sets `--keyboard-inset` on its paper from `utils/use_keyboard_inset` (the visualViewport's shortfall, ignored under 80px) so only the drawer rises; the page underneath never moves (a layout shift dismissed the iOS keyboard). From Kosh becceac. |
| [ADR-U12] | Pull to refresh | Accepted | `components/PullToRefresh` draws the pull for an app the browser draws none for (an installed app); the app decides `enabled` and what `onRefresh` does. Gesture rules in `utils/pull_gesture.ts` (tested): damped by half, 64px to trigger, decided after 8px (mostly down = pull, anything else is left alone), never inside or under an overlay or a box scrolled down. Fixed over the page, so the layout never moves. |
| [ADR-U13] | Tokens, not literals | Accepted | Colours, shadows and fonts are read from the theme everywhere except `theme/theme.config.tsx`, so a team's branding (ADR-035) and dark mode reach every screen. `yarn lint:design` (`scripts/lint-design.mjs`; pre-commit, pre-push, CI) fails on a colour literal or a named font elsewhere; a literal the theme cannot reach (a worker's canvas, a third party's logo) carries `// design-literal: <why>`. From Kosh. |
| [ADR-U14] | The contrast floor is in the palette | Accepted | Every stock `main` colour reaches AA (4.5:1) against its `contrastText` (white in light mode, black in dark), and primary and error also as text on both backgrounds; `contrastThreshold: 4.5` makes MUI pick a readable `contrastText` for a team's own primary. `theme/theme.config.test.ts` checks these pairs in both modes and for sample team colours. Warning yellow is a fill, never text. |
| [ADR-U15] | Styling goes through `sx`, never system props | Accepted | MUI 9 removed system props (`<Box mt={2}>`, `<Typography fontWeight={600}>`): layout and typography values go in `sx`. A component's own `color` prop takes a palette name only (`primary`, `error`, `textSecondary`, `textDisabled`, `textPrimary`); a path such as `"text.secondary"` type-checks but reaches the DOM and paints nothing, so `yarn lint:design` fails on it (rule 3), and a path belongs in `sx={{ color: "text.secondary" }}`. Slots are set through `slotProps` (`paper`, `primary`, …), not `PaperProps` or `primaryTypographyProps`. Moved from MUI 7 on 2026-12-07. |

## Technical Guidelines

### Structure
- `src/form/`, `src/layout/`, `src/feedback/`, `src/data-display/`, `src/navigation/` re-export MUI components.
- `src/rhf-form/` contains `useRhfForm` and `RhfTextField`, `RhfSelect`, etc.
- `src/components/` for custom composites (e.g., `ErrorAlert`, `LoadingSpinner`).

### Usage
```typescript
import { Button } from '@connected-repo/ui-mui/form/Button';
import { RhfTextField } from '@connected-repo/ui-mui/rhf-form/RhfTextField';
```

### Design Standards
The full direction is `docs/design/direction.md`; words follow `docs/design/voice.md`.
- **Spacing**: Use `theme.spacing` (8px). Common: `p: 2` (16px), `mb: 3` (24px).
- **Colour and depth**: palette roles (`"primary.main"`, `"error.lighter"`, `"action.hover"`), `alpha(theme.palette.…, n)` for tints, `boxShadow: 0–24` for shadows; never a literal (ADR-U11).
- **Transitions**: `theme.transitions.create(["opacity", "transform"], { duration: theme.transitions.duration.short })`; never `all`.
- **Touch**: Min 44x44px targets.

### Best Practices
- **NO** root imports (`from '@connected-repo/ui-mui'`).
- **YES** extend MUI props for all custom wrappers.
- **YES** use `sx` for overrides; avoid inline styles.
