import { db } from "@backend/db/db";
import type { journalEntryCreatedFanoutTaskDef } from "@backend/events/events.schema";
import { notify } from "@backend/modules/notifications/services/notify.notifications.service";
import { teamAppIdentity } from "@backend/modules/teams/services/branding.teams.service";
import { logger } from "@backend/utils/logger.utils";
import type { Static } from "pg-tbus";

/**
 * Fan out `journal_entry_created` to every teammate except the author, each
 * on the channels they chose (`notify`, root ADR-059). Explicit iteration
 * rather than a Novu Topic: teams are small (<50 members), every person has
 * their own choices, and we avoid the topic-membership bookkeeping on team
 * join/leave. Links open the team's own host when it has one
 * (`teamAppIdentity`).
 *
 * One person's failure is logged but does NOT throw: one bad recipient
 * shouldn't take down the whole fan-out. The task only re-throws if EVERY
 * recipient failed (the queue or the database is down), so pg-tbus retries.
 */
export const journalEntryCreatedFanoutHandler = async ({
	input,
}: {
	input: Static<typeof journalEntryCreatedFanoutTaskDef.schema>;
}) => {
	const { entryId, teamId, authorUserId, authorName, contentPreview } = input;

	// A task runs outside a request, so it names its team instead of the
	// tenant scope; soft-deleted members stay out (the table's own scope).
	// `<>` leaves out pending invitations too: they have no account yet.
	const userIds = await db.teamMembers
		.unscope("default")
		.where({ teamId, userId: { not: authorUserId } })
		.pluck("userId");
	const recipients = userIds.filter((id): id is string => id !== null);
	if (recipients.length === 0) return;

	const team = await db.teamsApp
		.where({ id: teamId })
		.select("name", "slug", "appName")
		.takeOptional();
	const appUrl = team ? teamAppIdentity(team).origin : undefined;

	let failures = 0;
	for (const userId of recipients) {
		try {
			await notify({
				kind: "journal_entry_created",
				userId,
				payload: { entryId, authorName, contentPreview, appUrl },
			});
		} catch (err) {
			failures += 1;
			logger.warn(
				{ err, userId, entryId },
				"[journalEntryCreatedFanout] per-recipient notify failed",
			);
		}
	}

	if (failures === recipients.length) {
		throw new Error(
			`[journalEntryCreatedFanout] all ${recipients.length} notifications failed for entry ${entryId}`,
		);
	}
};
