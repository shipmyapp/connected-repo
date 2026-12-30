import { Typography } from "@connected-repo/ui-mui/data-display/Typography";
import { Alert } from "@connected-repo/ui-mui/feedback/Alert";
import { Skeleton } from "@connected-repo/ui-mui/feedback/Skeleton";
import { Button } from "@connected-repo/ui-mui/form/Button";
import { Switch } from "@connected-repo/ui-mui/form/Switch";
import { Box } from "@connected-repo/ui-mui/layout/Box";
import { Card } from "@connected-repo/ui-mui/layout/Card";
import { Container } from "@connected-repo/ui-mui/layout/Container";
import { Stack } from "@connected-repo/ui-mui/layout/Stack";
import {
	NOTIFICATION_CHANNELS,
	NOTIFICATION_KINDS,
	type NotificationPreferencesView,
	withChannel,
} from "@connected-repo/zod-schemas/notifications/notifications";
import {
	CHANNEL_LABEL,
	KIND_COPY,
	switchState,
} from "@frontend/lib/notifications/notification_prefs";
import { useNotificationPreferences } from "@frontend/lib/notifications/use-notification-preferences";
import { orpc } from "@frontend/utils/orpc.tanstack.client";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import { useQuery } from "@tanstack/react-query";
import { Link as RouterLink } from "react-router";

/**
 * What reaches the person, and how (root ADR-059): each kind of notification,
 * in the app, as a push and by email. One set for the account, the same in
 * every team and on every device. Online only: the choices live on the
 * account, so offline the page says so and changes nothing.
 */
export default function NotificationPreferencesPage() {
	const prefs = useNotificationPreferences();
	const devices = useQuery({ ...orpc.devices.list.queryOptions(), enabled: prefs.isOnline });
	const hasPushDevice = (devices.data ?? []).some((device) => device.pushHere);

	return (
		<Container maxWidth="md" sx={{ py: 4 }}>
			<Stack spacing={3}>
				<Box>
					<Button component={RouterLink} to="/profile" startIcon={<ArrowBackIcon />} size="small">
						Profile
					</Button>
					<Typography variant="h4" component="h1" sx={{ fontWeight: 700, mt: 1 }}>
						Notifications
					</Typography>
					<Typography variant="body2" color="textSecondary">
						Set once for your account, in every team and on every device.
					</Typography>
				</Box>

				{!prefs.isOnline && (
					<Alert severity="info" data-testid="notification-prefs-offline">
						You're offline. Change these once you're back online.
					</Alert>
				)}
				{prefs.isError && (
					<Alert
						severity="error"
						action={
							<Button color="inherit" size="small" onClick={prefs.refetch}>
								Try again
							</Button>
						}
					>
						Couldn't load your notification choices.
					</Alert>
				)}
				{prefs.isLoading && <Skeleton variant="rounded" height={160} />}
				{prefs.view && (
					<KindCards
						view={prefs.view}
						isOnline={prefs.isOnline}
						hasPushDevice={hasPushDevice}
						onSave={prefs.save}
					/>
				)}
			</Stack>
		</Container>
	);
}

function KindCards({
	view,
	isOnline,
	hasPushDevice,
	onSave,
}: {
	view: NotificationPreferencesView;
	isOnline: boolean;
	hasPushDevice: boolean;
	onSave: (preferences: NotificationPreferencesView["preferences"]) => void;
}) {
	return (
		<Stack spacing={2}>
			{NOTIFICATION_KINDS.map((kind) => (
				<Card
					key={kind}
					sx={{ p: 2.5, borderRadius: 2, border: "1px solid", borderColor: "divider" }}
					data-testid={`notification-kind-${kind}`}
				>
					<Typography variant="body1" sx={{ fontWeight: 600 }}>
						{KIND_COPY[kind].title}
					</Typography>
					<Typography variant="caption" color="textSecondary">
						{KIND_COPY[kind].detail}
					</Typography>
					<Stack direction={{ xs: "column", sm: "row" }} spacing={{ xs: 0, sm: 3 }} sx={{ mt: 1 }}>
						{NOTIFICATION_CHANNELS.map((channel) => {
							const state = switchState(view, kind, channel, { isOnline, hasPushDevice });
							return (
								<Box key={channel} sx={{ minWidth: 0 }}>
									<Stack direction="row" sx={{ alignItems: "center" }} spacing={1}>
										<Switch
											checked={state.checked}
											disabled={state.disabled}
											onChange={(event) =>
												onSave(withChannel(view.preferences, kind, channel, event.target.checked))
											}
											slotProps={{
												input: {
													"aria-label": `${KIND_COPY[kind].title}: ${CHANNEL_LABEL[channel]}`,
												},
											}}
										/>
										<Typography variant="body2">{CHANNEL_LABEL[channel]}</Typography>
									</Stack>
									{state.note && (
										<Typography
											variant="caption"
											color="textSecondary"
											sx={{ display: "block", pl: 1 }}
										>
											{state.note}
										</Typography>
									)}
								</Box>
							);
						})}
					</Stack>
				</Card>
			))}
		</Stack>
	);
}
