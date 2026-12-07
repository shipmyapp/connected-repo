import { When } from "@connected-repo/ui-mui/components/When";
import { Chip } from "@connected-repo/ui-mui/data-display/Chip";
import {
	Table,
	TableBody,
	TableCell,
	TableContainer,
	TableHead,
	TableRow,
} from "@connected-repo/ui-mui/data-display/Table";
import {
	Dialog,
	DialogActions,
	DialogContent,
	DialogTitle,
} from "@connected-repo/ui-mui/feedback/Dialog";
import { QueryState } from "@connected-repo/ui-mui/feedback/QueryState";
import { Button } from "@connected-repo/ui-mui/form/Button";
import type { AppPlatform } from "@connected-repo/zod-schemas/device.zod";
import { orpc, type SuperAdminOutputs } from "@superadmin/utils/orpc.client";
import { useQuery } from "@tanstack/react-query";

type Device = SuperAdminOutputs["listUserDevices"][number];

export const PLATFORM_LABEL: Record<AppPlatform, string> = {
	ios: "iPhone/iPad",
	android: "Android",
	desktop: "Computer",
};

/** What the device is, in a few words: "iPhone · Safari 18 (Home Screen app)". */
const deviceName = (device: Device): string => {
	const parts = [device.model ?? PLATFORM_LABEL[device.platform], device.browser, device.os]
		.filter((part): part is string => Boolean(part))
		.join(" · ");
	return device.isStandalone ? `${parts} (the installed app)` : parts;
};

function InstallCell({ device }: { device: Device }) {
	if (device.installedHere) {
		return (
			<>
				<Chip size="small" color="success" label="Installed" />{" "}
				{device.openedInstalledAt !== null && (
					<>
						opened <When at={device.openedInstalledAt} />
					</>
				)}
			</>
		);
	}
	if (device.probablyUninstalled) return <Chip size="small" label="Probably uninstalled" />;
	if (device.triedWithoutInstall) {
		const blocker = device.installTries?.blocker?.reason;
		return (
			<Chip
				size="small"
				color="warning"
				label={blocker ? `Tried, not installed (${blocker})` : "Tried, not installed"}
			/>
		);
	}
	return "—";
}

interface UserDevicesDialogProps {
	/** The account whose devices to show; null keeps the dialog closed. */
	user: { id: string; email: string | null; name: string } | null;
	onClose: () => void;
}

/**
 * One person's devices: where the app is installed, where they tried and
 * stopped, push. Read only, to call and help (from MyPropInfo's console).
 */
export function UserDevicesDialog({ user, onClose }: UserDevicesDialogProps) {
	const devices = useQuery({
		...orpc.listUserDevices.queryOptions({ input: { userId: user?.id ?? "" } }),
		enabled: user !== null,
	});
	return (
		<Dialog open={user !== null} onClose={onClose} maxWidth="lg" fullWidth>
			<DialogTitle>Devices of {user?.email ?? user?.name}</DialogTitle>
			<DialogContent>
				<QueryState
					query={devices}
					isEmpty={(rows) => rows.length === 0}
					emptyText="No device has reported yet."
				>
					{(rows) => (
						<TableContainer>
							<Table size="small">
								<TableHead>
									<TableRow>
										<TableCell>Device</TableCell>
										<TableCell>App</TableCell>
										<TableCell>Push</TableCell>
										<TableCell>First seen</TableCell>
										<TableCell>Last seen</TableCell>
									</TableRow>
								</TableHead>
								<TableBody>
									{rows.map((device) => (
										<TableRow key={device.id}>
											<TableCell>{deviceName(device)}</TableCell>
											<TableCell>
												<InstallCell device={device} />
											</TableCell>
											<TableCell>{device.pushOn ? "On" : (device.pushPermission ?? "—")}</TableCell>
											<TableCell>
												<When at={device.firstSeenAt} />
											</TableCell>
											<TableCell>
												<When at={device.lastSeenAt} />
											</TableCell>
										</TableRow>
									))}
								</TableBody>
							</Table>
						</TableContainer>
					)}
				</QueryState>
			</DialogContent>
			<DialogActions>
				<Button onClick={onClose}>Close</Button>
			</DialogActions>
		</Dialog>
	);
}
