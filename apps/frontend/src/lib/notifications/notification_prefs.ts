import {
	anyEmailOn,
	isChannelOn,
	type NotificationChannel,
	type NotificationKind,
	type NotificationPreferencesView,
} from "@connected-repo/zod-schemas/notifications/notifications";

/**
 * What the notification settings page and "Get notified" show, decided
 * without React (root ADR-059). Rules for which channels a message takes are
 * in `@connected-repo/zod-schemas/notifications/notifications`; this file only
 * draws them.
 */

/** Each kind's line on the settings page. A new kind adds its line here. */
export const KIND_COPY: Record<NotificationKind, { title: string; detail: string }> = {
	journal_entry_created: {
		title: "A teammate writes an entry",
		detail: "In any team you share with others.",
	},
	journal_reminder: {
		title: "Your reminder to write",
		detail: "At the reminder times you set on your profile.",
	},
};

export const CHANNEL_LABEL: Record<NotificationChannel, string> = {
	inApp: "In the app",
	push: "Push",
	email: "Email",
};

/** How push stands on the device in the person's hand. */
export type PushStanding = "on" | "off" | "blocked" | "install_first" | "unsupported";

export const pushStandingOf = (facts: {
	/** Firebase is configured in this build. */
	isConfigured: boolean;
	isOn: boolean;
	/** An iPhone outside the installed app: push works only once installed. */
	needsInstallFirst: boolean;
	/** The browser's notification permission, or null without the API. */
	permission: NotificationPermission | null;
}): PushStanding => {
	if (!facts.isConfigured) return "unsupported";
	if (facts.needsInstallFirst) return "install_first";
	if (facts.permission === null) return "unsupported";
	if (facts.isOn) return "on";
	if (facts.permission === "denied") return "blocked";
	return "off";
};

export interface SwitchState {
	checked: boolean;
	disabled: boolean;
	/** Why it is greyed out or will not reach the person, when it is. */
	note: string | null;
}

/**
 * One switch on the page: the person's choice (else the default), editable
 * only online and, for email, only with a verified address. A push that is on
 * but has no device to reach says so: it starts reaching the person once a
 * device has push on.
 */
export const switchState = (
	view: NotificationPreferencesView,
	kind: NotificationKind,
	channel: NotificationChannel,
	context: { isOnline: boolean; hasPushDevice: boolean },
): SwitchState => {
	const checked = isChannelOn(view.preferences, kind, channel);
	if (channel === "email" && !view.canEmail) {
		return { checked: false, disabled: true, note: "Your account has no confirmed email address." };
	}
	const note =
		channel === "push" && checked && !context.hasPushDevice
			? "Reaches you once a device has push on."
			: null;
	return { checked, disabled: !context.isOnline, note };
};

/** The "Email" switch on the profile card: on when any kind emails. */
export const emailSwitchOn = (view: NotificationPreferencesView | undefined): boolean =>
	Boolean(view?.canEmail && anyEmailOn(view.preferences));

export type GetNotifiedWay = "push" | "email" | "email_too" | null;

/**
 * The next way a person lacks (MyPropInfo's "Get notified" through Kosh),
 * on the template's asks ladder (root ADR-043): push on this device first,
 * but only when the ladder lets the push ask show now (not snoozed, not
 * shown this visit, online); otherwise, or with push on, email when it can
 * reach them and is off; with both, nothing.
 */
export const nextWay = (
	standing: PushStanding,
	view: NotificationPreferencesView | undefined,
	isPushAskDue: boolean,
): GetNotifiedWay => {
	if ((standing === "off" || standing === "install_first") && isPushAskDue) return "push";
	if (!view?.canEmail || anyEmailOn(view.preferences)) return null;
	return standing === "on" ? "email_too" : "email";
};
