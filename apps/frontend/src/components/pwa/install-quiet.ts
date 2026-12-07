/**
 * When the automatic install offer holds back and looks again later.
 *
 * Paths: before sign-in, and the pages outside the app's shell that a person
 * passes through on the way somewhere (a connected app's consent, an account
 * waiting to be deleted, the Terms to accept). `devices.here` is refused on
 * some of them, which would otherwise read as "due". Add a project's own
 * public paths here. From MyPropInfo's and Kosh's quiet paths.
 */
const QUIET_PATHS = ["/auth", "/oauth", "/account/deletion-pending", "/legal"];

export const isQuietPath = (pathname: string): boolean =>
	QUIET_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));

/**
 * Someone is typing, or a dialog or drawer is open: a sheet now would take the
 * focus or cover what they are doing. From Kosh 1f80dfb.
 */
export const isBusy = (doc: Document): boolean => {
	if (doc.querySelector('[role="dialog"][aria-modal="true"]')) return true;
	const active = doc.activeElement;
	return (
		active instanceof HTMLElement &&
		(active.isContentEditable || active.matches("input, textarea, select"))
	);
};
