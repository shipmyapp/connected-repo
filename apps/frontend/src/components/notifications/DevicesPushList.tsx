import { When } from "@connected-repo/ui-mui/components/When";
import { Typography } from "@connected-repo/ui-mui/data-display/Typography";
import { Skeleton } from "@connected-repo/ui-mui/feedback/Skeleton";
import { Box } from "@connected-repo/ui-mui/layout/Box";
import { Stack } from "@connected-repo/ui-mui/layout/Stack";
import type { DeviceListItem } from "@connected-repo/zod-schemas/device.zod";
import { describeSession } from "@frontend/utils/format_session";
import { orpc } from "@frontend/utils/orpc.tanstack.client";
import { useQuery } from "@tanstack/react-query";

const stateOf = (device: DeviceListItem): string =>
	`${device.installedHere ? "App installed" : "In the browser"} · ${device.pushHere ? "push on" : "push off"}`;

/**
 * The person's other devices and whether their notifications reach each one
 * (`devices.list`): push goes to every device with push on, and each device
 * turns its own push on or off. From Kosh's devices list and MyPropInfo's
 * DevicesCard. Read online; offline the card shows nothing here.
 */
export function DevicesPushList({ isOnline }: { isOnline: boolean }) {
	const devices = useQuery({ ...orpc.devices.list.queryOptions(), enabled: isOnline });
	if (!isOnline) return null;
	if (devices.isPending) return <Skeleton variant="rounded" height={48} />;
	const others = (devices.data ?? []).filter((device) => !device.isThisDevice);
	if (others.length === 0) return null;
	return (
		<Stack spacing={1} data-testid="devices-push-list">
			<Typography variant="body1" sx={{ fontWeight: 600 }}>
				Your other devices
			</Typography>
			{others.map((device) => (
				<Box key={device.id}>
					<Typography variant="body2">
						{describeSession({ browser: device.browser, os: device.os, device: device.model })}
					</Typography>
					<Typography variant="caption" color="text.secondary">
						{stateOf(device)} · last used <When at={device.lastSeenAt} />
					</Typography>
				</Box>
			))}
			<Typography variant="caption" color="text.secondary">
				Push is turned on or off on each device itself.
			</Typography>
		</Stack>
	);
}
