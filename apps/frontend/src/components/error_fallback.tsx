import { ErrorScreen } from "@connected-repo/ui-mui/feedback/ErrorScreen";
import { describeRouteError } from "@connected-repo/ui-mui/utils/route_error";
import { RecoveryActions } from "@frontend/components/pwa/RecoveryActions";
import { useEffect } from "react";
import { useRouteError } from "react-router";

/**
 * Route-level error element: a real page for 404s and for thrown errors,
 * never a blank screen. Crashes (not router responses) are reported to
 * Sentry lazily, so the SDK is not pulled in by this file. A 404 links back;
 * anything else offers the ways out (`RecoveryActions`): Try again takes a new
 * version first, the usual cure when an old build met a newer server (root
 * ADR-056), and Reset app clears the saved app.
 */
export const CustomErrorBoundary = () => {
	const error = useRouteError();
	const { title, detail, isNotFound, isRouteResponse } = describeRouteError(error);

	useEffect(() => {
		if (error && !isRouteResponse) {
			void import("@sentry/react").then((Sentry) => {
				Sentry.captureException(error);
			});
		}
	}, [error, isRouteResponse]);

	if (isNotFound) {
		return (
			<ErrorScreen
				title={title}
				detail={detail}
				actionLabel="Back to the dashboard"
				actionHref="/dashboard"
			/>
		);
	}
	return (
		<ErrorScreen
			title={title}
			detail={detail}
			actions={<RecoveryActions tryLabel="Try again from the start" to="/dashboard" />}
		/>
	);
};
