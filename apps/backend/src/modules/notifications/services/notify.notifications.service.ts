import { db } from "@backend/db/db";
import { notificationDispatchTaskDef } from "@backend/events/events.schema";
import { tbus } from "@backend/events/tbus";
import {
	type Channels,
	channelsFor,
	isSilent,
	type NotificationKind,
} from "@connected-repo/zod-schemas/notifications/notifications";

/** The Novu workflow each kind goes out through; its steps skip a channel that is off. */
const WORKFLOW_OF: Record<NotificationKind, string> = {
	journal_entry_created: "journal-entry-created",
	journal_reminder: "user-reminder",
};

type NotifyResult =
	| { sent: false; why: "no_account" | "silent" }
	| { sent: true; channels: Channels };

/** Whether the person has a device with push on and a live push address. */
const hasPushDevice = async (userId: string): Promise<boolean> =>
	db.devices.where({ userId, pushOffAt: null, fcmToken: { not: null } }).exists();

/**
 * One message of a switchable kind to one person (root ADR-059), from a task
 * handler: their choices for that kind (`users.notification_prefs`, the same
 * in every team), whether a device of theirs has push on and whether their
 * address is verified pick the channels (`channelsFor`). Nothing on: nothing is
 * queued. Otherwise one `notification_dispatch` task carries the channel
 * switches in the payload, and the workflow's steps skip what is off. With
 * email on, the address goes along so the subscriber has it.
 *
 * Throws when the task cannot be queued, so the calling task retries; push
 * reaches every device of theirs with push on (the subscriber's FCM addresses,
 * `syncNovuFcmCredentials`).
 */
export const notify = async (input: {
	kind: NotificationKind;
	userId: string;
	payload: Record<string, unknown>;
}): Promise<NotifyResult> => {
	const { kind, userId, payload } = input;
	const [person, pushDevice] = await Promise.all([
		db.users
			.find(userId)
			.select("email", "emailVerified", "name", "notificationPrefs")
			.takeOptional(),
		hasPushDevice(userId),
	]);
	if (!person) return { sent: false, why: "no_account" };
	const email = person.email && person.emailVerified ? person.email : null;
	const channels = channelsFor(kind, person.notificationPrefs, {
		pushDevice,
		email: email !== null,
	});
	if (isSilent(channels)) return { sent: false, why: "silent" };
	await tbus.send(
		notificationDispatchTaskDef.from({
			workflowId: WORKFLOW_OF[kind],
			to: {
				subscriberId: userId,
				...(channels.email && email ? { email, firstName: person.name } : {}),
			},
			payload: { ...payload, ...channels },
		}),
	);
	return { sent: true, channels };
};
