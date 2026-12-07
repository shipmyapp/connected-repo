/**
 * Which builds of the web app the server still serves (ADR-056; from MyPropInfo, where an
 * installed app kept a build from before a rename and could not open a screen).
 *
 * Every request from the web app names its build by the time it was built (`APP_BUILD_HEADER`,
 * an ISO time). The server keeps a minimum; a build made before it is told to update (426,
 * `UPDATE_REQUIRED`) and the app takes the new version. A request with no build named (the
 * mobile apps, a connected app, an OpenAPI caller, a web build from before this rule) is never
 * refused: it could not act on it.
 */
export const APP_BUILD_HEADER = "x-app-build";

/** The code the server answers an out-of-date build with, and the app listens for. */
export const UPDATE_REQUIRED = "UPDATE_REQUIRED";

/** Whether a build is older than the minimum. Anything missing or unreadable, on either side, is not refused. */
export function isBuildTooOld(
	builtAt: string | null | undefined,
	minimum: string | null | undefined,
): boolean {
	if (!builtAt || !minimum) return false;
	const built = Date.parse(builtAt);
	const floor = Date.parse(minimum);
	if (Number.isNaN(built) || Number.isNaN(floor)) return false;
	return built < floor;
}

/**
 * A key, field or path the server keeps only for builds still out there that need it. Each has a
 * last day; removing it raises the minimum build to `minimumBuildAfter`, so a build that still
 * reads it is told to update instead of breaking.
 */
export type CompatShim = {
	/** What is kept, in a few words. */
	what: string;
	/** Why, and since when. */
	why: string;
	/** Where it lives, so removal is one search away. */
	where: readonly string[];
	/** The last day it is kept (YYYY-MM-DD, UTC). */
	removeAfter: string;
	/** The first build that no longer needs it (ISO time); the minimum once it is removed. */
	minimumBuildAfter: string;
};

/** The shims whose last day (UTC) has passed: each should be removed and the minimum build raised. */
export function overdueShims(shims: readonly CompatShim[], now: number): CompatShim[] {
	return shims.filter((shim) => Date.parse(`${shim.removeAfter}T23:59:59.999Z`) < now);
}
