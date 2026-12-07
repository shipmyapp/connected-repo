import { Typography } from "@connected-repo/ui-mui/data-display/Typography";
import { Box } from "@connected-repo/ui-mui/layout/Box";
import { Stack } from "@connected-repo/ui-mui/layout/Stack";
import { useUpdateRequired } from "@frontend/lib/app-update/app-update";
import { useTenant } from "@frontend/tenant/TenantContext";
import { RecoveryActions } from "./RecoveryActions";

/**
 * The server no longer serves this build (426 `UPDATE_REQUIRED`, root ADR-056) and taking the new
 * version on its own did not help (lib/app-update): say so over everything, with the two ways
 * out. Rendered outside the router (App.tsx), so it shows even when a screen has failed.
 */
export function UpdateRequiredScreen() {
	const isRequired = useUpdateRequired((state) => state.isRequired);
	const { brand } = useTenant();
	if (!isRequired) return null;
	return (
		<Box
			role="alertdialog"
			aria-labelledby="update-required-title"
			sx={{
				position: "fixed",
				inset: 0,
				zIndex: (theme) => theme.zIndex.modal + 10,
				display: "grid",
				placeItems: "center",
				px: 2,
				bgcolor: "background.default",
			}}
		>
			<Stack spacing={2} sx={{ alignItems: "center", textAlign: "center", maxWidth: 380 }}>
				<Typography id="update-required-title" variant="h5" component="h1" sx={{ fontWeight: 700 }}>
					Update needed
				</Typography>
				<Typography color="textSecondary">
					This version of {brand.appName} is out of date. Update to carry on; you stay signed in,
					and changes not yet synced are kept.
				</Typography>
				<RecoveryActions tryLabel="Update" />
			</Stack>
		</Box>
	);
}
