import type { CompatShim } from "@connected-repo/zod-schemas/devices/app_build.rules";

/**
 * What the server keeps only for web app builds still installed that need it, each with its
 * last day (root ADR-056). `compat.contract.test.ts` fails the day after, and the server reports
 * it to Sentry at start (`utils/compat.utils.ts`), so it cannot be forgotten: remove the shim
 * (every file in `where`) and raise `MINIMUM_APP_BUILD` to its `minimumBuildAfter` in the same
 * commit, so a build that still reads it is told to update (426, `UPDATE_REQUIRED`) instead of
 * breaking.
 *
 * Add an entry whenever a change would break a build already out there:
 * - an output an old build reads is renamed or removed. In this offline-first app that includes
 *   each synced table's pull-bundle select schema: an old build mirrors those rows into Dexie;
 * - an input an old build's offline queue may still push is renamed, removed or made required.
 *   Queued writes from an old build arrive days later: a new input field is optional, and absent
 *   means unchanged (never "set to empty"), so an old build's write does not wipe it.
 *
 * Never count on `MINIMUM_APP_BUILD` for builds older than the header itself: they name no build
 * and are always served.
 */
export const COMPAT_SHIMS: readonly CompatShim[] = [];

/**
 * The oldest web app build the user app still serves (the time it names in `x-app-build`: when
 * the frontend was built); `null` serves every build. Raise it when a shim above is removed, to
 * that shim's `minimumBuildAfter`, or when a change too wide for a shim lands, to that commit's
 * time (a build made after the commit carries it). Never a time in the future.
 */
export const MINIMUM_APP_BUILD: string | null = null;
