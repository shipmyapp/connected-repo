import { describe, expect, it } from "vitest";
import { emailSwitchOn, nextWay, pushStandingOf, switchState } from "./notification_prefs";

const view = (preferences = {}, canEmail = true) => ({ preferences, canEmail });
const online = { isOnline: true, hasPushDevice: true };

describe("the settings page switches", () => {
	it("show the defaults: in the app and push on, email off", () => {
		expect(switchState(view(), "journal_reminder", "inApp", online).checked).toBe(true);
		expect(switchState(view(), "journal_reminder", "push", online).checked).toBe(true);
		expect(switchState(view(), "journal_reminder", "email", online).checked).toBe(false);
	});

	it("show the person's own choice", () => {
		const chosen = view({ journal_entry_created: { push: false, email: true } });
		expect(switchState(chosen, "journal_entry_created", "push", online).checked).toBe(false);
		expect(switchState(chosen, "journal_entry_created", "email", online).checked).toBe(true);
	});

	it("cannot be changed offline", () => {
		const offline = { isOnline: false, hasPushDevice: true };
		expect(switchState(view(), "journal_reminder", "inApp", offline).disabled).toBe(true);
		expect(switchState(view(), "journal_reminder", "inApp", online).disabled).toBe(false);
	});

	it("keep email off and say why without a confirmed address", () => {
		const state = switchState(
			view({ journal_reminder: { email: true } }, false),
			"journal_reminder",
			"email",
			online,
		);
		expect(state).toMatchObject({ checked: false, disabled: true });
		expect(state.note).toMatch(/email address/);
	});

	it("say a push on reaches the person only once a device has push on", () => {
		const noDevice = { isOnline: true, hasPushDevice: false };
		expect(switchState(view(), "journal_reminder", "push", noDevice).note).toMatch(/device/);
		expect(switchState(view(), "journal_reminder", "push", online).note).toBeNull();
	});

	it("read the one Email switch as on when any kind emails", () => {
		expect(emailSwitchOn(view())).toBe(false);
		expect(emailSwitchOn(view({ journal_reminder: { email: true } }))).toBe(true);
		expect(emailSwitchOn(view({ journal_reminder: { email: true } }, false))).toBe(false);
		expect(emailSwitchOn(undefined)).toBe(false);
	});
});

describe("how push stands on this device", () => {
	const base = {
		isConfigured: true,
		isOn: false,
		needsInstallFirst: false,
		permission: "default" as const,
	};
	it("tells each case apart", () => {
		expect(pushStandingOf(base)).toBe("off");
		expect(pushStandingOf({ ...base, isOn: true, permission: "granted" })).toBe("on");
		expect(pushStandingOf({ ...base, permission: "denied" })).toBe("blocked");
		expect(pushStandingOf({ ...base, needsInstallFirst: true, permission: null })).toBe(
			"install_first",
		);
		expect(pushStandingOf({ ...base, permission: null })).toBe("unsupported");
		expect(pushStandingOf({ ...base, isConfigured: false })).toBe("unsupported");
	});
});

describe("Get notified offers the next way a person lacks", () => {
	it("offers push on this device first, when the ask ladder allows it now", () => {
		expect(nextWay("off", view(), true)).toBe("push");
		expect(nextWay("install_first", view(), true)).toBe("push");
	});

	it("offers email while push is snoozed, blocked or unsupported here", () => {
		expect(nextWay("off", view(), false)).toBe("email");
		expect(nextWay("blocked", view(), true)).toBe("email");
		expect(nextWay("unsupported", view(), true)).toBe("email");
	});

	it("offers email too once push is on", () => {
		expect(nextWay("on", view(), true)).toBe("email_too");
	});

	it("offers nothing when email is on, cannot reach the person, or is not known yet", () => {
		expect(nextWay("on", view({ journal_reminder: { email: true } }), true)).toBeNull();
		expect(nextWay("blocked", view({}, false), true)).toBeNull();
		expect(nextWay("off", undefined, false)).toBeNull();
	});
});
