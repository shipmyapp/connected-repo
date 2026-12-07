import { authorizeUrl } from "@frontend/modules/auth/lib/pending-oauth";

/**
 * Where a sign-in lands, for every door (Google, Apple, email + password).
 *
 * - A team host signs in to ITSELF: the OAuth callback lands on the shared app
 *   host (backend VITE_API_URL), and Better Auth then redirects here
 *   (trustedOrigins admits the host of a live team). The `.<root>` cookie is
 *   readable on both.
 * - Same-origin deploys leave VITE_USER_APP_URL empty: the visible origin.
 * - An AI app's authorize request waiting for this sign-in (ADR-045) is
 *   resumed instead of opening the dashboard.
 */
export const signInTarget = ({
	isTenant,
	origin,
	userAppUrl,
	apiBase,
	oauthResume,
}: {
	isTenant: boolean;
	origin: string;
	userAppUrl: string | undefined;
	apiBase: string | undefined;
	oauthResume: string | null;
}): { appOrigin: string; callbackURL: string } => {
	const appOrigin = isTenant ? origin : userAppUrl || origin;
	const callbackURL = oauthResume
		? authorizeUrl(apiBase ?? origin, oauthResume)
		: `${appOrigin}/dashboard`;
	return { appOrigin, callbackURL };
};
