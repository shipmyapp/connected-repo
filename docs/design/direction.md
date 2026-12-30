# Design direction

How screens built on this template look and move: the rules every app keeps. What this app chose inside them is in [brief.md](./brief.md), and what makes a screen good beyond them is `.claude/skills/design-direction/craft.md`. Read it before you build or restyle a screen; the words on the screen follow [voice.md](./voice.md).

The values live in code, not here: `packages/ui-mui/src/theme/theme.config.tsx` is the theme for both the app and the console. When this page and the file disagree, the file wins and this page is corrected in the same commit. A fork replaces the palette with its brand and keeps the rules.

From MyPropInfo's design direction and Kosh's design system, with the product parts left out (see `docs/derived-apps-review-2026-12.md`).

## 1. Principles

- **Mobile first.** Design at 390 px wide, then widen. `xs` is a phone, `md` and up a desktop. A phone screen has one column; a desktop may add a second beside it, never a different flow.
- **One main action per screen.** At most one filled `primary` button on a screen or in a dialog: the thing the person came to do. Everything else is outlined, text or an icon button. A list never carries a filled button on every row.
- **Calm by default.** Colour carries meaning (the main action, a link, a state), not decoration. One soft surface per group, not a box per item.
- **Tokens, not literals.** Every colour, font, shadow, radius and duration comes from the theme. `yarn lint:design` fails on a colour literal or a font name outside the theme (section 8).
- **The same thing looks the same everywhere.** A time is `<When>`, a destructive act is `ConfirmDialog`, a page's head is `PageHeader`, a query's states are `QueryState`. If a second look for the same thing appears, fix the shared piece in `packages/ui-mui` instead (root ADR-030).

## 2. Colour

The palette has light and dark sets with the same roles. A team host re-colours `primary`, `secondary` and the light background from its branding (root ADR-035), so a screen never assumes the stock blue.

| Role | Use | Never |
| --- | --- | --- |
| `primary` | The one main button, the focus ring, links, the selected item | A second filled button on the same screen; decoration |
| `secondary` | Quiet controls, secondary chips | Body text on the page background |
| `success` / `warning` / `error` / `info` | States: done, needs attention, failed or destructive, information | The only signal: a state always has an icon or a word beside its colour |
| `text.primary` / `text.secondary` | Words; second lines, captions and counts | |
| `text.disabled` | Disabled controls and decoration | Words someone must read (it is under 3:1) |
| `background.default` / `background.paper` | The page; cards, sheets and dialogs on it | |
| `divider` | Hairlines between items, card edges | Heavy borders around every item |
| `*.lighter` | Hover, selected and tinted backgrounds | Text |

**Contrast floor.** Text and the background it sits on are at least 4.5:1 (3:1 for text 24 px and up, or 19 px bold, and for icons and control borders). `theme.config.test.ts` checks every stock pair: each status colour's `contrastText` on its `main`, `text.primary` and `text.secondary` on both backgrounds, and `primary` and `error` as text on both backgrounds. The palette sets `contrastThreshold: 4.5`, so a team's own primary gets black or white text by the same floor. Changing a colour means running that test, and fixing the colour rather than the test.

**Dark mode** is not an inverted afterthought: check every screen in both. Tints use `alpha(theme.palette.<role>.main, n)` inside an `sx` callback, never a hand-mixed `rgba(...)`.

**Outside the theme.** A few places cannot read it: `apps/frontend/index.html` (the boot splash and `theme-color`), the PWA manifest in `vite.config.ts`, `DEFAULT_APP_BRAND` in `packages/zod-schemas/src/tenant.utils.ts`, a canvas drawn in a worker, the email layout in `apps/backend/src/novu/lib/layout.ts`. They repeat a theme colour by hand; a palette change updates them in the same commit. A third party's logo (`GoogleIcon`) keeps its own colours.

## 3. Type

- The system stack (`theme.typography.fontFamily`): no font download, native on every platform. A fork that wants a brand font self-hosts it (`@fontsource-variable/*`) so the installed app works offline and the CSP needs no new origin; it never loads one from a font CDN.
- Sizes come from the variants (`h1` to `h6`, `subtitle1/2`, `body1/2`, `caption`, `button`), never a `fontSize` in pixels on a page. One `h1` per page (its `PageHeader`); headings go down in order.
- Nothing below 12 px. Body text is 16 px on a phone (`body1`).
- Fields type at 16 px on touch screens so iOS never zooms (ADR-U03); pinch-zoom stays allowed.
- Numbers that line up in a column use `fontVariantNumeric: "tabular-nums"`. Codes, keys and ids use the generic `monospace` family.
- Sentence case everywhere: titles, buttons, labels, menu items (voice.md).

## 4. Space, shape and depth

- **Spacing** is the 8 px grid: `p: 2` is 16 px, `gap: 1.5` is 12 px. No pixel padding or margin in `sx` unless it matches something outside the grid (a safe-area inset, a hairline).
- **Radius**: `shape.borderRadius` (5 px) for fields, buttons and cards; sheets and dialogs are rounded by the theme (20 px). In `sx`, a bare `borderRadius: 2` means twice the theme's radius, not 2 px; write `"2px"` when you mean pixels.
- **A bare number up to 1 is a fraction** in MUI's `sx` for widths and heights: `width: 1` is 100%, `minHeight: 1` is 100%. Write `"1px"` for one pixel.
- **Depth** comes from `theme.shadows`: `boxShadow: 1` to `4` for cards and floating controls, the theme's dialog shadow for sheets. No hand-written `box-shadow`.
- **Surfaces**: one soft surface per group (a `Card` or `Paper` around a section), with dividers between its rows, not a bordered box per item. Inputs, chips and placeholders keep their fills.

## 5. Layout and touch

- **Touch targets** are at least 44 × 44 px on touch screens (the theme does this for buttons and icon buttons, ADR-U07). A control drawn smaller (a chip, a small icon) keeps a 44 px hit area around it; desktop tables stay dense.
- **Safe areas**: anything pinned to an edge pads with `env(safe-area-inset-*)`. Anything pinned to the top sits below `TOP_INSET` (`components/layout/top-inset.ts`), so the update strip pushes it down (frontend ADR-F17).
- **Dialogs are drawers** (ADR-U04): bottom sheet on a phone, right-hand panel from `md`. Write a plain `Dialog`; the theme docks it. Its actions sit at the bottom, Cancel left, the main act right.
- **Rows that run off the edge** scroll sideways and only sideways (`overflowX: "auto"`, `overflowY: "hidden"`), with room inside for the focus ring.
- **Long text** wraps (`overflowWrap: "anywhere"` on names, addresses and ids) or truncates with the full text available on hover or tap; it never pushes the layout wider than the screen.
- **Bottom-docked things** (a toast, an action bar) never cover each other or the main button.

## 6. States

Every screen and every query has all of these, designed, not left to chance (`QueryState` renders the first four for one query):

- **Loading**: a `Skeleton` in the shape of what is coming, never a full-screen spinner for part of a page (ADR-U02). The top progress bar shows reads and saves.
- **Error**: what failed and a way out (Try again, Back); the words follow voice.md.
- **Empty**: what will be here and the one action that fills it. An honest empty state, never a made-up number or sample data presented as real.
- **Content.**
- **Offline**: the app works offline (root blueprint); a screen that needs the network says so in one line and keeps what it can show.
- **Disabled**: say why, in a helper line or a tooltip, when it is not obvious.

## 7. Motion

- Use the theme's own tokens: `theme.transitions.create(["opacity", "transform"], { duration: theme.transitions.duration.short })` with `easing.easeInOut` (or `easeOut` on enter, `easeIn` on exit). `shortest`/`shorter` (150–200 ms) for hover, press and toggles; `short`/`standard` (250–300 ms) for content and dialogs; `complex` (375 ms) at most, for a page-level change.
- Animate `opacity` and `transform` only, never `all`, and never layout properties (`width`, `height`, `top`).
- Motion answers something the person did, once. At most one thing on screen loops, and only to say something is live.
- Reduced motion is handled by the theme (ADR-U07): every animation ends at once. A component that animates in JavaScript checks `prefers-reduced-motion` itself and keeps only the fade.

## 8. Accessibility

The floor is in the theme (ADR-U07): focus ring, reduced motion, 44 px targets, no double-tap delay. On top of it, every component:

- An icon-only button has an `aria-label`; a decorative icon or picture is `aria-hidden`.
- A toggle chip says its state (`aria-pressed`); a dialog is labelled by its title.
- A field has a visible label, not only a placeholder; its error is tied to it (`helperText`).
- Colour is never the only signal (section 2).
- Toasts are read out, even under an open dialog (ADR-U09).

## 9. Pictures

- Illustrations for empty states and onboarding are optional. If a fork adds them, all of them share one style, written down as one prompt line in this file, so new ones match.
- A picture that fails to load falls back to nothing or a plain shape, never a broken-image icon.
- Pictures are compressed (WebP or AVIF), sized for the largest place they appear, and lazily loaded below the fold.

## 10. The guards

Two, because half of this can only be seen once the screen is drawn. The source:

`yarn lint:design` (`scripts/lint-design.mjs`) scans `apps/frontend/src`, `apps/superadmin/src` and `packages/ui-mui/src` and fails on:

- a colour literal (`#hex`, `rgb()`, `rgba()`, `hsl()`) in a string outside the theme file;
- a `fontFamily` naming a font outside the theme file (the generic families `inherit`, `monospace`, `serif`, `sans-serif` and `system-ui` are fine);
- `transition: "all …"` (section 7) and a `fontSize` under 12 px (section 3).

Tests are not scanned. A literal that cannot come from the theme (a canvas in a worker, a third party's logo, the fallback shown when the theme itself failed) carries `// design-literal: <why>` on its line or in the three lines above. It runs in the pre-commit hook on staged files, in pre-push and in CI.

The rendered screens: `yarn check:design` (`apps/frontend/e2e/design.spec.ts`, also part of the e2e run in CI) opens the app's screens signed in, at 390 and 1440 px, in light and dark, and fails on: sideways scrolling, or anything hanging off the screen; words cut off by a box; contrast under the floor; words under 12 px; a tap target under 44 px on a phone; more than one filled primary button; not exactly one `h1`; an icon button with no name; `transition: all`; an emoji as an icon; gradient words, frosted glass outside the app bar, a thick line down one side of a box, a box inside a box. Words over a picture or a gradient cannot be measured: check those by eye. `yarn design:shoot` runs the same and keeps a picture of every screen in `docs/design/shots/`.

The console is covered by the source guard only.
