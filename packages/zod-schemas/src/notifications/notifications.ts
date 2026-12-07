import { z } from "zod";

/**
 * Which ways one message goes out, for one person (root ADR-059; ported from
 * MyPropInfo's notification matrix through Kosh 8bd8be2). Pure: the server asks
 * which channels a kind goes out on; the settings page shows and changes the
 * same choices.
 *
 * Only messages about the person's own account and teams have a kind. The
 * welcome goes once, at sign-up, before any choice exists; a team invitation
 * goes to an address that may have no account yet; the test push is an
 * operator's check. Those three are not switchable.
 *
 * A new kind adds its line here, its default, its copy on the settings page,
 * and a call to `notify()` with it, in the same change.
 */
export const NOTIFICATION_KINDS = [
	// A teammate wrote a journal entry in a team you share.
	"journal_entry_created",
	// Your own reminder to write, at the times you set.
	"journal_reminder",
] as const;

export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export const notificationKindZod = z.enum(NOTIFICATION_KINDS);

export const NOTIFICATION_CHANNELS = ["inApp", "push", "email"] as const;
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

export interface Channels {
	inApp: boolean;
	push: boolean;
	email: boolean;
}

const channelsZod = z
	.object({ inApp: z.boolean(), push: z.boolean(), email: z.boolean() })
	.partial()
	.strict();

const kindShape: Record<NotificationKind, z.ZodOptional<typeof channelsZod>> = {
	journal_entry_created: channelsZod.optional(),
	journal_reminder: channelsZod.optional(),
};

/**
 * The person's choices, per kind: any channel on or off; absent means the
 * default. Kept per account (`users.notification_prefs`), so they follow the
 * person to every device and every team: one person, one set of choices.
 */
export const notificationPreferencesZod = z.object(kindShape).strict();

export type NotificationPreferences = Partial<Record<NotificationKind, Partial<Channels>>>;

/** `notifications.preferences` and `notifications.setPreferences`. */
export const notificationPreferencesViewZod = z.object({
	preferences: notificationPreferencesZod,
	/** A verified address on the account: email can reach the person. */
	canEmail: z.boolean(),
});
export type NotificationPreferencesView = z.infer<typeof notificationPreferencesViewZod>;

export const setNotificationPreferencesInputZod = z.object({
	preferences: notificationPreferencesZod,
});

/**
 * The defaults are what the app did before there was a choice: in the app and
 * as a push, no email. Every channel of every kind can be switched.
 */
export const DEFAULT_CHANNELS: Record<NotificationKind, Channels> = {
	journal_entry_created: { inApp: true, push: true, email: false },
	journal_reminder: { inApp: true, push: true, email: false },
};

/** What can reach the person at all, whatever they chose. */
export interface Reach {
	/** A device of theirs with push on and a live push address. */
	pushDevice: boolean;
	/** A verified email address on the account. */
	email: boolean;
}

/**
 * The channels one message goes out on: the person's choice for that kind,
 * else the default, limited to what can reach them (push needs a device with
 * push on; email a verified address).
 */
export function channelsFor(
	kind: NotificationKind,
	preferences: NotificationPreferences | null | undefined,
	reach: Reach,
): Channels {
	const chosen = preferences?.[kind] ?? {};
	const defaults = DEFAULT_CHANNELS[kind];
	return {
		inApp: chosen.inApp ?? defaults.inApp,
		push: (chosen.push ?? defaults.push) && reach.pushDevice,
		email: (chosen.email ?? defaults.email) && reach.email,
	};
}

/** Nothing to send: the message is skipped, not queued. */
export const isSilent = (channels: Channels): boolean =>
	!channels.inApp && !channels.push && !channels.email;

/** What the settings page shows for one switch: the person's choice, else the default. */
export function isChannelOn(
	preferences: NotificationPreferences | null | undefined,
	kind: NotificationKind,
	channel: NotificationChannel,
): boolean {
	return preferences?.[kind]?.[channel] ?? DEFAULT_CHANNELS[kind][channel];
}

/** The preferences with one switch moved. */
export function withChannel(
	preferences: NotificationPreferences,
	kind: NotificationKind,
	channel: NotificationChannel,
	isOn: boolean,
): NotificationPreferences {
	return { ...preferences, [kind]: { ...preferences[kind], [channel]: isOn } };
}

/** Every email on or off at once (the "Email" switch on the profile card). */
export const withAllEmail = (
	preferences: NotificationPreferences,
	isOn: boolean,
): NotificationPreferences =>
	NOTIFICATION_KINDS.reduce((next, kind) => withChannel(next, kind, "email", isOn), preferences);

/** Whether any kind emails: the one "Email" switch reads on. */
export const anyEmailOn = (preferences: NotificationPreferences | null | undefined): boolean =>
	NOTIFICATION_KINDS.some((kind) => isChannelOn(preferences, kind, "email"));
