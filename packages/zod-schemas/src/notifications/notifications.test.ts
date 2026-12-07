import { describe, expect, it } from "vitest";
import {
	anyEmailOn,
	channelsFor,
	DEFAULT_CHANNELS,
	isChannelOn,
	isSilent,
	NOTIFICATION_KINDS,
	notificationPreferencesZod,
	withAllEmail,
	withChannel,
} from "./notifications";

const everywhere = { pushDevice: true, email: true };

describe("which ways a message goes out", () => {
	it("keeps what the app did before there was a choice: in the app and pushed, no email", () => {
		for (const kind of NOTIFICATION_KINDS) {
			expect(DEFAULT_CHANNELS[kind]).toEqual({ inApp: true, push: true, email: false });
			expect(channelsFor(kind, null, everywhere)).toEqual({
				inApp: true,
				push: true,
				email: false,
			});
		}
	});

	it("follows the person's choice for that kind only", () => {
		const prefs = { journal_entry_created: { push: false, email: true } };
		expect(channelsFor("journal_entry_created", prefs, everywhere)).toEqual({
			inApp: true,
			push: false,
			email: true,
		});
		expect(channelsFor("journal_reminder", prefs, everywhere)).toEqual(
			DEFAULT_CHANNELS.journal_reminder,
		);
	});

	it("pushes only with a device that has push on, and emails only a verified address", () => {
		const prefs = { journal_reminder: { email: true } };
		expect(channelsFor("journal_reminder", prefs, { pushDevice: false, email: true })).toEqual({
			inApp: true,
			push: false,
			email: true,
		});
		expect(channelsFor("journal_reminder", prefs, { pushDevice: true, email: false })).toEqual({
			inApp: true,
			push: true,
			email: false,
		});
	});

	it("is silent when every channel is off or out of reach", () => {
		const off = { journal_entry_created: { inApp: false, push: false, email: false } };
		expect(isSilent(channelsFor("journal_entry_created", off, everywhere))).toBe(true);
		const inAppOff = { journal_reminder: { inApp: false } };
		expect(
			isSilent(channelsFor("journal_reminder", inAppOff, { pushDevice: false, email: false })),
		).toBe(true);
		expect(isSilent(channelsFor("journal_reminder", inAppOff, everywhere))).toBe(false);
	});
});

describe("the settings switches", () => {
	it("show the choice, else the default", () => {
		expect(isChannelOn(undefined, "journal_reminder", "push")).toBe(true);
		expect(isChannelOn({ journal_reminder: { push: false } }, "journal_reminder", "push")).toBe(
			false,
		);
		expect(isChannelOn({}, "journal_reminder", "email")).toBe(false);
	});

	it("move one switch and leave the rest", () => {
		const prefs = withChannel(
			{ journal_reminder: { push: false } },
			"journal_reminder",
			"email",
			true,
		);
		expect(prefs).toEqual({ journal_reminder: { push: false, email: true } });
	});

	it("turn every email on or off at once", () => {
		expect(anyEmailOn({})).toBe(false);
		const on = withAllEmail({}, true);
		expect(NOTIFICATION_KINDS.every((kind) => isChannelOn(on, kind, "email"))).toBe(true);
		expect(anyEmailOn(on)).toBe(true);
		expect(anyEmailOn(withAllEmail(on, false))).toBe(false);
		expect(anyEmailOn({ journal_reminder: { email: true } })).toBe(true);
	});

	it("accept only known kinds and channels", () => {
		expect(notificationPreferencesZod.safeParse({}).success).toBe(true);
		expect(
			notificationPreferencesZod.safeParse({ journal_entry_created: { push: false } }).success,
		).toBe(true);
		expect(notificationPreferencesZod.safeParse({ nonsense: { push: false } }).success).toBe(false);
		expect(notificationPreferencesZod.safeParse({ journal_reminder: { sms: true } }).success).toBe(
			false,
		);
		expect(
			notificationPreferencesZod.safeParse({ journal_reminder: { push: "yes" } }).success,
		).toBe(false);
	});
});
