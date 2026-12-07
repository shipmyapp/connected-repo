import { db } from "@backend/db/db";
import type {
	NotificationPreferences,
	NotificationPreferencesView,
} from "@connected-repo/zod-schemas/notifications/notifications";

/**
 * A person's notification choices (root ADR-059): one set per account, the
 * same in every team and on every device. `canEmail`: a verified address, the
 * only one an email goes to.
 */
export const preferencesOf = async (userId: string): Promise<NotificationPreferencesView> => {
	const row = await db.users
		.find(userId)
		.select("email", "emailVerified", "notificationPrefs")
		.takeOptional();
	return {
		preferences: row?.notificationPrefs ?? {},
		canEmail: Boolean(row?.email && row.emailVerified),
	};
};

/** Replace the person's choices with the page's whole set (the page sends every switch it shows). */
export const savePreferences = async (
	userId: string,
	preferences: NotificationPreferences,
): Promise<NotificationPreferencesView> => {
	await db.users.find(userId).update({ notificationPrefs: preferences });
	return preferencesOf(userId);
};
