import type { DeviceListItem } from "@connected-repo/zod-schemas/device.zod";
import { isInstalledHere } from "@connected-repo/zod-schemas/devices/devices.rules";
import { devicesOf, factsOf } from "./device_state.devices.service";

/**
 * The person's devices, for the profile, last seen first: what each is,
 * whether the app is installed and push is on there (so their notifications
 * reach it), and which one is in their hand. Rows copied from `push_devices`
 * (`legacy-…`) are listed only while push is on there. From Kosh.
 */
export const listDevices = async (
	userId: string,
	deviceKey: string | null,
	now = Date.now(),
): Promise<DeviceListItem[]> => {
	const rows = (await devicesOf([userId])).sort((a, b) => b.lastSeenAt - a.lastSeenAt);
	const all = rows.map((row) => ({ row, facts: factsOf(row) }));
	return all
		.filter(({ row, facts }) => !row.deviceKey.startsWith("legacy-") || facts.hasLivePush)
		.map(({ row, facts }) => ({
			id: row.id,
			platform: row.platform,
			browser: row.browser,
			os: row.os,
			model: row.model,
			isStandalone: row.isStandalone,
			isThisDevice: deviceKey !== null && row.deviceKey === deviceKey,
			installedHere: isInstalledHere(
				facts,
				all.filter((other) => other.row !== row).map((other) => other.facts),
				now,
			),
			pushHere: facts.hasLivePush,
			lastSeenAt: row.lastSeenAt,
		}));
};
