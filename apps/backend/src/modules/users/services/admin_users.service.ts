import { db } from "@backend/db/db";
import { markSessionRevoked } from "@backend/modules/auth/services/revoked_sessions.auth.service";
import {
	appSummariesFor,
	appSummaryNone,
	withAppFilter,
} from "@backend/modules/devices/services/admin_devices.devices.service";
import { findDeletionBlockers } from "@backend/modules/users/services/deletion.users.service";
import type {
	SuperAdminUserListInput,
	SuperAdminUserListOutput,
} from "@connected-repo/zod-schemas/super_admin.zod";

/**
 * Every account, newest first, searched by name or email (case-insensitive)
 * and filtered by where the app is installed; each row carries its app summary.
 */
export async function listUsersForAdmin(
	input: SuperAdminUserListInput,
): Promise<SuperAdminUserListOutput> {
	const search = input.search?.trim();
	// Same split as listTeamsForAdmin: count the filter, order only the page.
	let filtered = withAppFilter(db.users, input.app);
	if (search) {
		filtered = filtered.where({
			OR: [{ name: { contains: search } }, { email: { contains: search } }],
		});
	}
	const [page, total] = await Promise.all([
		filtered
			.select("id", "name", "email", "phoneNumber", "createdAt", "deletionRequestedAt")
			.order({ createdAt: "DESC", id: "DESC" })
			.limit(input.limit)
			.offset(input.offset),
		filtered.count(),
	]);
	const apps = await appSummariesFor(page.map((row) => row.id));
	const rows = page.map((row) => ({ ...row, app: apps.get(row.id) ?? appSummaryNone }));
	return { rows, total: Number(total) };
}

/**
 * Ends every session of an account (the first move on a compromised one).
 * Through `unscope("default")`: the sessions table's default scope hides
 * expired and marked-invalid rows, and they go too. Each ended session is
 * marked revoked, so its signed cookie copy stops working at once instead of
 * at the end of the cookie cache. Returns how many rows went.
 */
export async function revokeAllSessionsForAdmin(userId: string): Promise<{ ended: number }> {
	const ids = await db.sessions.unscope("default").where({ userId }).pluck("id");
	const ended = await db.sessions.unscope("default").where({ userId }).delete();
	await Promise.all(ids.map((id) => markSessionRevoked(id)));
	return { ended };
}

/** How many sessions an account has that are still live (the audit's "before"). */
export async function countLiveSessionsForAdmin(userId: string): Promise<number> {
	return Number(await db.sessions.where({ userId }).count());
}

/** The audit's "before"/"after" for a deletion: the request time and the teams in the way. */
export async function deletionStateForAdmin(userId: string): Promise<
	| { exists: false }
	| {
			exists: true;
			deletionRequestedAt: number | null;
			blockers: { teamId: string; role: string; kind: string }[];
	  }
> {
	const row = await db.users.select("deletionRequestedAt").findOptional(userId);
	if (!row) return { exists: false };
	const blockers = await findDeletionBlockers(userId);
	return {
		exists: true,
		deletionRequestedAt: row.deletionRequestedAt,
		blockers: blockers.map((b) => ({ teamId: b.teamId, role: b.role, kind: b.kind })),
	};
}
