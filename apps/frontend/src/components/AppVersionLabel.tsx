import { Typography } from "@connected-repo/ui-mui/data-display/Typography";
import { Box } from "@connected-repo/ui-mui/layout/Box";
import { reloadToLatest } from "@frontend/lib/app-update/app-update";
import { APP_COMMIT, APP_VERSION } from "@frontend/utils/app_version";
import { checkForSwUpdate } from "@frontend/utils/sw_update_check";
import { useState } from "react";
import { toast } from "react-toastify";

interface AppVersionLabelProps {
	/** Prefix text before the version, e.g. "OneQ · ". */
	prefix?: string;
	align?: "left" | "center" | "right";
}

/**
 * Version-number label. Reads as plain caption text; tapping it forces the
 * browser to re-check the service-worker registration against the server
 * and toasts the outcome. A new version found is taken at once
 * (`reloadToLatest`): the tap asked for it (root ADR-056).
 */
export const AppVersionLabel = ({ prefix, align = "center" }: AppVersionLabelProps) => {
	const [checking, setChecking] = useState(false);

	const handleClick = async () => {
		if (checking) return;
		setChecking(true);
		try {
			const result = await checkForSwUpdate();
			if (result === "already-updating") {
				toast.info("Updating to the new version…");
				await reloadToLatest();
			} else if (result === "up-to-date") {
				toast.success("You're on the latest version.");
			} else {
				toast.error("Couldn't reach the update server.");
			}
		} finally {
			setChecking(false);
		}
	};

	return (
		<Box sx={{ textAlign: align, pt: 1 }}>
			<Typography
				component="span"
				variant="caption"
				role="button"
				tabIndex={0}
				onClick={handleClick}
				onKeyDown={(e) => {
					if (e.key === "Enter" || e.key === " ") {
						e.preventDefault();
						void handleClick();
					}
				}}
				title={APP_COMMIT ? `Check for updates (build ${APP_COMMIT})` : "Check for updates"}
				sx={{
					display: "inline-flex",
					alignItems: "center",
					justifyContent: "center",
					minWidth: 44,
					minHeight: 44,
					color: "text.secondary",
					letterSpacing: "0.03em",
					cursor: checking ? "wait" : "pointer",
					userSelect: "none",
					opacity: checking ? 0.6 : 1,
					transition: "opacity 0.15s ease-in-out",
					"&:hover": { color: "text.primary" },
				}}
			>
				{checking ? "Checking…" : `${prefix ?? ""}v${APP_VERSION}`}
			</Typography>
		</Box>
	);
};
