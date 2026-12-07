import { Typography } from "@connected-repo/ui-mui/data-display/Typography";
import { CircularProgress } from "@connected-repo/ui-mui/feedback/CircularProgress";
import { Button } from "@connected-repo/ui-mui/form/Button";
import { Box } from "@connected-repo/ui-mui/layout/Box";
import { Stack } from "@connected-repo/ui-mui/layout/Stack";
import { useTopInset } from "@frontend/components/layout/top-inset";
import { reloadToLatest, useNewVersion } from "@frontend/lib/app-update/app-update";
import { useTenant } from "@frontend/tenant/TenantContext";
import SystemUpdateAltRoundedIcon from "@mui/icons-material/SystemUpdateAltRounded";
import { useState } from "react";

/**
 * A new version on its way (lib/app-update, root ADR-056): a strip in its own row at the top that
 * says the version is downloading, then updating as it goes in on its own. It sits in the page's
 * flow and pushes the app down (`useTopInset`), so it never covers what is on screen. While
 * something is in hand (a form, a team switch, an upload) the version waits and the strip keeps
 * out of the way. Update shows only when a downloaded version did not go in on its own. Rendered
 * at the root layout, so it shows on the sign-in pages too.
 */
export function UpdateBanner() {
	const stage = useNewVersion((state) => state.stage);
	const isHeld = useNewVersion((state) => state.isHeld);
	const { brand } = useTenant();
	const [isUpdating, setIsUpdating] = useState(false);
	const [strip, setStrip] = useState<HTMLElement | null>(null);
	useTopInset(strip);

	if (stage === "none" || isHeld) return null;
	const isWorking = stage === "downloading" || stage === "updating" || isUpdating;
	const text =
		stage === "downloading"
			? `A new version of ${brand.appName} is downloading…`
			: isWorking
				? `Updating ${brand.appName}…`
				: `A new version of ${brand.appName} is ready.`;

	return (
		<Box
			ref={setStrip}
			role="status"
			aria-live="polite"
			data-testid="update-banner"
			sx={(theme) => ({
				// In the page's flow, at the very top: it pushes the app down rather than
				// covering it, and stays in view as the page scrolls.
				position: "sticky",
				top: 0,
				zIndex: theme.zIndex.appBar + 3,
				pt: "env(safe-area-inset-top)",
				bgcolor: "primary.main",
				color: "primary.contrastText",
			})}
		>
			<Stack
				direction="row"
				spacing={1.5}
				sx={{
					alignItems: "center",
					px: { xs: 1.5, sm: 3 },
					py: 0.75,
					maxWidth: 960,
					mx: "auto",
					minHeight: 44,
				}}
			>
				{isWorking ? (
					<CircularProgress size={16} color="inherit" aria-hidden />
				) : (
					<SystemUpdateAltRoundedIcon fontSize="small" sx={{ flexShrink: 0 }} />
				)}
				<Typography variant="body2" sx={{ fontWeight: 600, flexGrow: 1, lineHeight: 1.35 }}>
					{text}
				</Typography>
				{!isWorking && (
					<Button
						size="small"
						variant="contained"
						color="inherit"
						onClick={() => {
							setIsUpdating(true);
							void reloadToLatest();
						}}
						sx={{
							borderRadius: 999,
							textTransform: "none",
							fontWeight: 700,
							boxShadow: "none",
							color: "primary.main",
							bgcolor: "primary.contrastText",
						}}
					>
						Update
					</Button>
				)}
			</Stack>
		</Box>
	);
}
