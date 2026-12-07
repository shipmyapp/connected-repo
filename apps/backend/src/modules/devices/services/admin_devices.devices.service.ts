import { db } from "@backend/db/db";
import {
	type DeviceRow,
	devicesOf,
	factsOf,
} from "@backend/modules/devices/services/device_state.devices.service";
import { APP_PLATFORMS, type DevicePermission } from "@connected-repo/zod-schemas/device.zod";
import {
	isInstalledHere,
	isProbablyUninstalled,
} from "@connected-repo/zod-schemas/devices/devices.rules";
import { triedWithoutInstall } from "@connected-repo/zod-schemas/devices/install_tries.rules";
import type {
	SuperAdminAppFilter,
	SuperAdminAppSummary,
	SuperAdminUserDevice,
} from "@connected-repo/zod-schemas/super_admin.zod";

/*
 * The console's view of each person's app installs (from MyPropInfo ef003283,
 * 8eb2a7e1, read from `devices` as in its device_summary): who has it, where,
 * who wanted it and never got it, so an operator can call and help. Read only;
 * a device's push address and key never leave here.
 */

/** An account with no device reported yet. */
export const appSummaryNone: SuperAdminAppSummary = {
	installedOn: [],
	triedOn: [],
	lastOpenedInstalledAt: null,
	push: null,
	devices: 0,
};

/** One device with the rules applied against the account's other devices. */
const describe = (row: DeviceRow, own: readonly DeviceRow[], now: number): SuperAdminUserDevice => {
	const facts = factsOf(row);
	const siblings = own.filter((other) => other !== row).map(factsOf);
	const installedHere = isInstalledHere(facts, siblings, now);
	const firstInstalled = row.installedAt ?? row.openedInstalledAt;
	return {
		id: row.id,
		platform: row.platform,
		browser: row.browser,
		os: row.os,
		osVersion: row.osVersion,
		model: row.model,
		isStandalone: row.isStandalone,
		installedHere,
		probablyUninstalled: isProbablyUninstalled(facts, siblings, now),
		installedAt: row.installedAt,
		openedInstalledAt: row.openedInstalledAt,
		pushPermission: row.pushPermission,
		pushOn: facts.hasLivePush,
		installTries: row.installTries,
		triedWithoutInstall:
			row.installTries !== null &&
			!installedHere &&
			triedWithoutInstall(
				row.installTries,
				firstInstalled === null
					? undefined
					: { firstAt: firstInstalled, lastOpenedAt: row.openedInstalledAt ?? undefined },
			),
		firstSeenAt: row.firstSeenAt,
		lastSeenAt: row.lastSeenAt,
	};
};

/** "granted" when any device allows push; otherwise what the device seen last said. */
const pushOf = (devices: readonly SuperAdminUserDevice[]): DevicePermission | null => {
	if (devices.some((device) => device.pushPermission === "granted")) return "granted";
	const reported = devices
		.filter((device) => device.pushPermission !== null)
		.sort((a, b) => b.lastSeenAt - a.lastSeenAt);
	return reported[0]?.pushPermission ?? null;
};

const summaryOf = (devices: readonly SuperAdminUserDevice[]): SuperAdminAppSummary => {
	// Has the app: the app itself, or a browser that installed it, not probably uninstalled.
	const installed = devices.filter(
		(device) => (device.isStandalone || device.installedAt !== null) && !device.probablyUninstalled,
	);
	const openings = devices.flatMap((device) =>
		device.openedInstalledAt === null ? [] : [device.openedInstalledAt],
	);
	return {
		installedOn: APP_PLATFORMS.filter((platform) =>
			installed.some((device) => device.platform === platform),
		),
		triedOn: APP_PLATFORMS.filter((platform) =>
			devices.some((device) => device.platform === platform && device.triedWithoutInstall),
		),
		lastOpenedInstalledAt: openings.length ? Math.max(...openings) : null,
		push: pushOf(devices),
		devices: devices.length,
	};
};

/** Every device of one account, newest seen first. */
export async function devicesForAdmin(
	userId: string,
	now = Date.now(),
): Promise<SuperAdminUserDevice[]> {
	const rows = await devicesOf([userId]);
	return rows.map((row) => describe(row, rows, now)).sort((a, b) => b.lastSeenAt - a.lastSeenAt);
}

/** Each listed account's app summary (an account with no device reads as nothing yet). */
export async function appSummariesFor(
	userIds: string[],
	now = Date.now(),
): Promise<Map<string, SuperAdminAppSummary>> {
	const summaries = new Map<string, SuperAdminAppSummary>(
		userIds.map((id) => [id, appSummaryNone]),
	);
	if (userIds.length === 0) return summaries;
	const rows = await devicesOf(userIds);
	for (const userId of new Set(rows.map((row) => row.userId))) {
		const own = rows.filter((row) => row.userId === userId);
		summaries.set(userId, summaryOf(own.map((row) => describe(row, own, now))));
	}
	return summaries;
}

/** A device that has the app: the app itself, or a browser that installed it. */
const installedDevices = () =>
	db.devices.where({ OR: [{ isStandalone: true }, { installedAt: { not: null } }] });

/**
 * The Users page's App filter over every account, in the database. Simpler
 * than the summary: an install counts here even when it is probably
 * uninstalled (no visit for 30 days, a pruned push address).
 */
export const withAppFilter = <Q extends typeof db.users>(
	query: Q,
	filter: SuperAdminAppFilter | undefined,
) => {
	if (filter === "installed")
		return query.whereExists(installedDevices(), "devices.userId", "users.id");
	if (filter === "not_installed")
		return query.whereNotExists(installedDevices(), "devices.userId", "users.id");
	if (filter === "tried")
		return query
			.whereExists(db.devices.where({ installTries: { not: null } }), "devices.userId", "users.id")
			.whereNotExists(installedDevices(), "devices.userId", "users.id");
	return query;
};
