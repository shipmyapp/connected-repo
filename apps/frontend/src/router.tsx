import { LoadingSpinner } from "@connected-repo/ui-mui/components/LoadingSpinner";
import { Box } from "@connected-repo/ui-mui/layout/Box";
import { CustomErrorBoundary } from "@frontend/components/error_fallback";
import { AppLayout } from "@frontend/components/layout/AppLayout";
import { RootLayout } from "@frontend/components/layout/RootLayout";
import { authLoader, oauthConsentLoader } from "@frontend/utils/auth.loader";
import { sessionOnlyLoader } from "@frontend/utils/session_only.loader";
import { createBrowserRouter, type RouteObject, redirect } from "react-router";

type NavbarFields = {
	nb_icon?: string;
};

type BaseRouterWithNavbar = RouteObject & NavbarFields;
type ReactRouterWithNavbar = BaseRouterWithNavbar & {
	children?: ReactRouterWithNavbar[];
};

// HydrateFallback component for initial app loading
const HydrateFallback = () => (
	<Box
		sx={{
			display: "flex",
			alignItems: "center",
			justifyContent: "center",
			minHeight: "100vh",
			bgcolor: "background.default",
		}}
	>
		<LoadingSpinner size={48} />
	</Box>
);

// react-router `lazy` route property: the router awaits the chunk before
// swapping the page, so `useNavigation().state` is "loading" during the fetch
// (which drives the TopProgressBar) instead of React.lazy's blank-Suspense flash.
const lazyRoute = (importer: () => Promise<{ default: React.ComponentType }>) => async () => {
	const mod = await importer();
	return { Component: mod.default };
};

const routerObjectWithNavbar: ReactRouterWithNavbar[] = [
	{
		path: "/",
		Component: RootLayout,
		errorElement: <CustomErrorBoundary />,
		hydrateFallbackElement: <HydrateFallback />,
		children: [
			{
				index: true,
				loader: () => redirect("/dashboard"),
				// Never drawn (the loader redirects); without it React Router warns
				// that the matched leaf route has no element.
				Component: () => null,
			},
			{
				path: "auth/*",
				lazy: lazyRoute(() => import("@frontend/modules/auth/auth.router")),
			},
			// An AI app asking to connect (ADR-045): the consent screen, after
			// sign-in. Outside AppLayout: no sync, no local database.
			{
				path: "oauth/consent",
				loader: oauthConsentLoader,
				lazy: lazyRoute(() => import("@frontend/modules/connected-apps/pages/OAuthConsent.page")),
			},
			// An account scheduled for deletion, and the Terms/Privacy agreement:
			// one page each, outside AppLayout (no sync, no local database).
			{
				path: "account/deletion-pending",
				loader: sessionOnlyLoader,
				lazy: lazyRoute(() => import("@frontend/pages/DeletionPending.page")),
			},
			{
				path: "legal/accept",
				loader: sessionOnlyLoader,
				lazy: lazyRoute(() => import("@frontend/pages/AcceptLegal.page")),
			},
			// Authenticated routes with AppLayout
			{
				element: <AppLayout />,
				loader: authLoader,
				children: [
					{
						path: "dashboard",
						lazy: lazyRoute(() => import("@frontend/pages/Dashboard.page")),
					},
					{
						path: "journal-entries/*",
						lazy: lazyRoute(
							() => import("@frontend/modules/journal-entries/journal-entries.router"),
						),
					},
					{
						path: "teams/*",
						lazy: lazyRoute(() => import("@frontend/modules/teams/teams.router")),
					},
					{
						path: "profile",
						lazy: lazyRoute(() => import("@frontend/pages/Profile.page")),
					},
					{
						path: "profile/notifications",
						lazy: lazyRoute(() => import("@frontend/pages/NotificationPreferences.page")),
					},
					{
						path: "settings/sync",
						lazy: lazyRoute(() => import("@frontend/pages/SettingsSync.page")),
					},
				],
			},
		],
	},
];

// Not wrapped by Sentry, so the SDK stays out of the first bundle: tracing
// names pages from the address, route-shaped by `scrubSpan` (instrumentation.ts).
export const router = createBrowserRouter(routerObjectWithNavbar);
