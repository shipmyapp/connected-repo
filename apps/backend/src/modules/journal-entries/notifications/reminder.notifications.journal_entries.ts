import type { userReminderTaskDef } from "@backend/events/events.schema";
import { notify } from "@backend/modules/notifications/services/notify.notifications.service";
import { logger } from "@backend/utils/logger.utils";
import type { Static } from "pg-tbus";

/** A person's reminder, on the channels they chose for `journal_reminder` (root ADR-059). */
export const reminderNotificationJournalEntryHandler = async ({
	input,
}: {
	input: Static<typeof userReminderTaskDef.schema>;
}) => {
	const { userId, reminderTime } = input;

	try {
		await notify({ kind: "journal_reminder", userId, payload: { reminderTime } });
	} catch (error) {
		logger.error({ userId, error }, "Error processing journal-entry reminder notification");
		// Re-throw so pg-tbus applies the task's retry policy.
		throw error;
	}
};
