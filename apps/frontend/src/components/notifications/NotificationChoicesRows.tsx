import { Typography } from "@connected-repo/ui-mui/data-display/Typography";
import { Button } from "@connected-repo/ui-mui/form/Button";
import { Switch } from "@connected-repo/ui-mui/form/Switch";
import { Box } from "@connected-repo/ui-mui/layout/Box";
import { Stack } from "@connected-repo/ui-mui/layout/Stack";
import { withAllEmail } from "@connected-repo/zod-schemas/notifications/notifications";
import { emailSwitchOn } from "@frontend/lib/notifications/notification_prefs";
import { useNotificationPreferences } from "@frontend/lib/notifications/use-notification-preferences";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import { Link as RouterLink } from "react-router";

/** The settings page for every kind and channel (root ADR-059). */
const NOTIFICATION_PREFS_PATH = "/profile/notifications";

/**
 * On the profile's Notifications card: one Email switch for every kind, and
 * the way to the page that sets each kind and channel. Choices are the
 * account's, the same on every device and in every team; changed online only.
 */
export function NotificationChoicesRows() {
	const prefs = useNotificationPreferences();
	const view = prefs.view;
	const emailNote = !prefs.isOnline
		? "You're offline. Reconnect to change it."
		: view && !view.canEmail
			? "No confirmed email address on your account."
			: "To your sign-in address, for every kind you choose.";
	return (
		<>
			<Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ py: 1 }}>
				<Box>
					<Typography variant="body1" sx={{ fontWeight: 600 }}>
						Email
					</Typography>
					<Typography variant="caption" color="text.secondary">
						{emailNote}
					</Typography>
				</Box>
				<Switch
					checked={emailSwitchOn(view)}
					disabled={!view || !view.canEmail || !prefs.isOnline || prefs.isSaving}
					onChange={(event) => {
						if (view) prefs.save(withAllEmail(view.preferences, event.target.checked));
					}}
					slotProps={{ input: { "aria-label": "Email notifications" } }}
					data-testid="email-switch"
				/>
			</Stack>
			<Button
				component={RouterLink}
				to={NOTIFICATION_PREFS_PATH}
				color="inherit"
				endIcon={<ChevronRightIcon />}
				sx={{ justifyContent: "space-between", minHeight: 48, px: 0, fontWeight: 500 }}
				data-testid="notification-choices-link"
			>
				Choose what reaches you, and how
			</Button>
		</>
	);
}
