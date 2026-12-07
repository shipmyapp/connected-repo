import { Typography } from "@connected-repo/ui-mui/data-display/Typography";
import { Button } from "@connected-repo/ui-mui/form/Button";
import { Switch } from "@connected-repo/ui-mui/form/Switch";
import { Box } from "@connected-repo/ui-mui/layout/Box";
import { Card } from "@connected-repo/ui-mui/layout/Card";
import { Stack } from "@connected-repo/ui-mui/layout/Stack";
import { describeError } from "@connected-repo/ui-mui/utils/rpc_errors";
import { DevicesPushList } from "@frontend/components/notifications/DevicesPushList";
import { NotificationChoicesRows } from "@frontend/components/notifications/NotificationChoicesRows";
import { usePwaInstallCtx } from "@frontend/components/notifications/PwaInstallHost";
import { useOnlineStatus } from "@frontend/hooks/useOnlineStatus";
import { getDeviceEnv } from "@frontend/lib/device/device-env";
import type { PushStanding } from "@frontend/lib/notifications/notification_prefs";
import { usePushStanding } from "@frontend/lib/notifications/use-push-standing";
import { orpc } from "@frontend/utils/orpc.tanstack.client";
import AddIcon from "@mui/icons-material/Add";
import CloseIcon from "@mui/icons-material/Close";
import InstallMobileIcon from "@mui/icons-material/InstallMobile";
import { Divider, IconButton } from "@mui/material";
import { TimePicker } from "@mui/x-date-pickers/TimePicker";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import dayjs, { type Dayjs } from "dayjs";
import { useState } from "react";
import { toast } from "react-toastify";

/** One line under the switch: how push stands on this device, as the person can act on it. */
const STANDING_LINE: Record<PushStanding, string> = {
	on: "Notifications reach this device.",
	off: "Turn it on to get notifications here.",
	blocked: "Your browser blocks notifications here. Allow them in its site settings.",
	install_first: "On iPhone, push works in the installed app. Install it, then turn push on there.",
	unsupported: "This browser doesn't support notifications.",
};

export const NotificationSettings = () => {
	const queryClient = useQueryClient();
	const pwa = usePwaInstallCtx();
	const device = getDeviceEnv();
	const push = usePushStanding();
	const needsInstallFirst = push.needsInstallFirst;
	const pushOn = push.isOn;
	const pushPending = push.pending !== null;
	const isOnline = useOnlineStatus();

	const { data: serverTimes = [] } = useQuery({
		...orpc.notifications.getReminderTimes.queryOptions({}),
	});

	// Local draft so users can edit multiple rows before we hit the API.
	// Falls back to server state on load or after refetch.
	const [draftTimes, setDraftTimes] = useState<string[] | null>(null);
	const times = draftTimes ?? serverTimes;

	const setTimesMutation = useMutation(
		orpc.notifications.setReminderTimes.mutationOptions({
			onSuccess: () => {
				queryClient.invalidateQueries({
					queryKey: orpc.notifications.getReminderTimes.queryOptions({}).queryKey,
				});
				setDraftTimes(null);
				toast.success("Reminder times saved");
			},
			onError: (err) => {
				toast.error(describeError(err));
			},
		}),
	);

	const commitTimes = (next: string[]) => {
		setDraftTimes(next);
		// Dedupe + sort so the API contract stays clean.
		const unique = Array.from(new Set(next)).sort();
		setTimesMutation.mutate({ times: unique });
	};

	const updateAt = (index: number, next: Dayjs | null) => {
		if (!next) return;
		const nextArray = [...times];
		nextArray[index] = next.format("HH:mm");
		commitTimes(nextArray);
	};

	const removeAt = (index: number) => {
		commitTimes(times.filter((_, i) => i !== index));
	};

	const addTime = () => {
		const suggestion = dayjs().hour(21).minute(0).format("HH:mm");
		// If suggestion collides, offset by 30 mins per collision until unique.
		let candidate = suggestion;
		let cursor = dayjs(candidate, "HH:mm");
		while (times.includes(candidate)) {
			cursor = cursor.add(30, "minute");
			candidate = cursor.format("HH:mm");
		}
		commitTimes([...times, candidate]);
	};

	return (
		<Card
			sx={{
				p: 3,
				borderRadius: 2,
				border: "1px solid",
				borderColor: "divider",
			}}
		>
			<Stack spacing={2}>
				<Box>
					<Typography variant="h6" sx={{ fontWeight: 700 }}>
						Notifications
					</Typography>
					<Typography variant="body2" color="textSecondary">
						Push is set on each device. What reaches you is set once for your account.
					</Typography>
				</Box>

				<Stack
					direction="row"
					sx={{ alignItems: "center", justifyContent: "space-between", py: 1 }}
				>
					<Box>
						<Typography variant="body1" sx={{ fontWeight: 600 }}>
							Push on this device
						</Typography>
						<Typography variant="caption" color="textSecondary">
							{STANDING_LINE[push.standing]}
						</Typography>
					</Box>
					{needsInstallFirst ? (
						<Button
							variant="outlined"
							size="small"
							startIcon={<InstallMobileIcon />}
							onClick={() => void pwa.install()}
						>
							Install app
						</Button>
					) : (
						<Switch
							checked={pushOn}
							disabled={pushPending}
							onChange={(e) => void push.toggle(e.target.checked)}
						/>
					)}
				</Stack>

				{!needsInstallFirst && !device.isStandalone && pushOn && (
					<Stack
						direction="row"
						sx={{ alignItems: "center", justifyContent: "space-between", py: 1 }}
					>
						<Box>
							<Typography variant="body2" color="textSecondary">
								Install the app for its own window and icon.
							</Typography>
						</Box>
						<Button
							variant="text"
							size="small"
							startIcon={<InstallMobileIcon />}
							onClick={() => void pwa.install()}
						>
							Install app
						</Button>
					</Stack>
				)}

				<NotificationChoicesRows />

				<DevicesPushList isOnline={isOnline} />

				<Divider />

				<Box>
					<Typography variant="body1" sx={{ fontWeight: 600 }}>
						Daily reminders
					</Typography>
					<Typography variant="caption" color="textSecondary">
						In your time zone ({Intl.DateTimeFormat().resolvedOptions().timeZone ?? "local"}).
					</Typography>
				</Box>

				<Stack spacing={1.5}>
					{times.map((time, index) => (
						<Stack
							// biome-ignore lint/suspicious/noArrayIndexKey: order-stable list, index is fine here
							key={`${time}-${index}`}
							direction="row"
							spacing={1}
							sx={{ alignItems: "center" }}
						>
							<TimePicker
								value={dayjs(time, "HH:mm")}
								onChange={(next) => updateAt(index, next)}
								ampm={false}
								minutesStep={5}
								sx={{ flex: 1 }}
							/>
							<IconButton onClick={() => removeAt(index)} aria-label="Remove reminder time">
								<CloseIcon />
							</IconButton>
						</Stack>
					))}
					<Button
						variant="outlined"
						startIcon={<AddIcon />}
						onClick={addTime}
						disabled={setTimesMutation.isPending}
					>
						Add reminder time
					</Button>
				</Stack>
			</Stack>
		</Card>
	);
};
