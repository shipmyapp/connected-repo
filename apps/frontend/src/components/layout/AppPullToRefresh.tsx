import { PullToRefresh } from "@connected-repo/ui-mui/components/PullToRefresh";
import { TOP_INSET } from "@frontend/components/layout/top-inset";
import { getDeviceEnv } from "@frontend/lib/device/device-env";
import { requestSyncNow } from "@frontend/utils/sync-triggers";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

/**
 * A pull brings in what changed now: a forced DataWorker cycle (pull and push,
 * past the two-minute throttle; ADR-F03) and the screen's own server
 * queries. Never a reload: the workers, pending writes and uploads carry on.
 */
export const refreshNow = (queryClient: QueryClient): Promise<unknown> =>
	Promise.all([requestSyncNow(), queryClient.refetchQueries({ type: "active" })]);

/** Only the installed app on a touch screen: a browser tab has its own pull and reload. */
const isPullWanted = (): boolean =>
	getDeviceEnv().isStandalone && (window.matchMedia?.("(pointer: coarse)").matches ?? false);

/** Pull to refresh for the signed-in app (ADR-F18), coming out from under the app bar. */
export const AppPullToRefresh = () => {
	const queryClient = useQueryClient();
	const [enabled] = useState(isPullWanted);
	return (
		<PullToRefresh
			enabled={enabled}
			onRefresh={() => refreshNow(queryClient)}
			top={`calc(${TOP_INSET} + 56px)`}
		/>
	);
};
