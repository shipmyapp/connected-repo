import { LinearProgress } from "@connected-repo/ui-mui/feedback/LinearProgress";
import { Box } from "@connected-repo/ui-mui/layout/Box";
import { TOP_INSET } from "@frontend/components/layout/top-inset";
import { useIsFetching, useIsMutating } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useNavigation } from "react-router";

// Small delay so instant answers don't flash the bar
const SHOW_DELAY_MS = 120;
/** Once drawn, the bar stays a moment so a quick answer does not flicker. */
const LINGER_MS = 250;

/**
 * The thin line at the top: while the next page loads, while a screen reads
 * what it has never read, and while a change saves. Refetching what is
 * already on screen never draws it. From MyPropInfo, via Kosh becceac.
 */
export const TopProgressBar = () => {
	const navigation = useNavigation();
	const isFirstReading =
		useIsFetching({
			predicate: (query) =>
				query.state.data === undefined && query.state.fetchStatus === "fetching",
		}) > 0;
	const isSaving = useIsMutating() > 0;
	const isBusy = navigation.state !== "idle" || isFirstReading || isSaving;
	const [visible, setVisible] = useState(false);

	useEffect(() => {
		const t = setTimeout(() => setVisible(isBusy), isBusy ? SHOW_DELAY_MS : LINGER_MS);
		return () => clearTimeout(t);
	}, [isBusy]);

	if (!visible) return null;

	return (
		<Box
			role="progressbar"
			aria-label="Loading"
			sx={{
				position: "fixed",
				top: TOP_INSET,
				left: 0,
				right: 0,
				// Sit above the app bar but below modals/tooltips so route
				// transitions don't paint over dialogs or select popovers.
				zIndex: (theme) => theme.zIndex.appBar + 2,
			}}
		>
			<LinearProgress sx={{ height: 3 }} />
		</Box>
	);
};
