import { db } from "@backend/db/db";
import { tbus } from "@backend/events/tbus";
import { notificationsRouter } from "@backend/modules/notifications/notifications.router";
import { notify } from "@backend/modules/notifications/services/notify.notifications.service";
import { createUserAndLogin } from "@backend/test/utils/user-auth.utils";
import { createRouterClient } from "@orpc/server";
import { ulid } from "ulid";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Dispatch = {
	workflowId: string;
	to: { subscriberId: string; email?: string; firstName?: string };
	payload: Record<string, unknown>;
};

/** The one notification_dispatch task queued since the last clear. */
const queued = (): Dispatch => {
	expect(tbus.send).toHaveBeenCalledTimes(1);
	const [task] = vi.mocked(tbus.send).mock.calls[0] ?? [];
	const sent: { task_name: string; data: Dispatch } = JSON.parse(JSON.stringify(task));
	expect(sent.task_name).toBe("notification_dispatch");
	return sent.data;
};

const addDevice = async (userId: string, push: "on" | "off" | "none") => {
	const now = Date.now();
	await db.devices.create({
		id: ulid(),
		userId,
		deviceKey: ulid(),
		platform: "android",
		fcmToken: push === "none" ? null : `fcm-${ulid()}`,
		pushOffAt: push === "off" ? now : null,
		firstSeenAt: now,
		lastSeenAt: now,
	});
};

describe("notify: the channels one message goes out on", () => {
	beforeEach(() => {
		vi.mocked(tbus.send).mockClear();
	});

	it("goes in the app and as a push by default, with a device that has push on", async () => {
		const { user } = await createUserAndLogin();
		await addDevice(user.id, "on");
		const result = await notify({
			kind: "journal_reminder",
			userId: user.id,
			payload: { reminderTime: "08:00" },
		});
		expect(result).toEqual({ sent: true, channels: { inApp: true, push: true, email: false } });
		const task = queued();
		expect(task.workflowId).toBe("user-reminder");
		expect(task.to).toEqual({ subscriberId: user.id });
		expect(task.payload).toEqual({ reminderTime: "08:00", inApp: true, push: true, email: false });
	});

	it("does not push when no device has push on", async () => {
		const { user } = await createUserAndLogin();
		await addDevice(user.id, "off");
		await addDevice(user.id, "none");
		await notify({ kind: "journal_entry_created", userId: user.id, payload: { entryId: "e" } });
		expect(queued().payload).toMatchObject({ inApp: true, push: false, email: false });
	});

	it("emails a verified address when chosen, and sends it along for the subscriber", async () => {
		const { user } = await createUserAndLogin();
		await db.users
			.find(user.id)
			.update({ notificationPrefs: { journal_entry_created: { email: true, push: false } } });
		await notify({ kind: "journal_entry_created", userId: user.id, payload: { entryId: "e" } });
		const task = queued();
		expect(task.workflowId).toBe("journal-entry-created");
		expect(task.to).toEqual({ subscriberId: user.id, email: user.email, firstName: user.name });
		expect(task.payload).toMatchObject({ inApp: true, push: false, email: true });
	});

	it("never emails an unverified address", async () => {
		const { user } = await createUserAndLogin({}, { verified: false });
		await db.users
			.find(user.id)
			.update({ notificationPrefs: { journal_reminder: { email: true } } });
		await notify({ kind: "journal_reminder", userId: user.id, payload: {} });
		const task = queued();
		expect(task.to).toEqual({ subscriberId: user.id });
		expect(task.payload).toMatchObject({ email: false });
	});

	it("queues nothing when every channel is off", async () => {
		const { user } = await createUserAndLogin();
		await addDevice(user.id, "on");
		await db.users.find(user.id).update({
			notificationPrefs: { journal_reminder: { inApp: false, push: false, email: false } },
		});
		expect(await notify({ kind: "journal_reminder", userId: user.id, payload: {} })).toEqual({
			sent: false,
			why: "silent",
		});
		expect(tbus.send).not.toHaveBeenCalled();
	});

	it("throws when the task cannot be queued, so the calling task retries", async () => {
		const { user } = await createUserAndLogin();
		vi.mocked(tbus.send).mockRejectedValueOnce(new Error("queue down"));
		await expect(
			notify({ kind: "journal_reminder", userId: user.id, payload: {} }),
		).rejects.toThrow("queue down");
	});
});

describe("notifications.preferences and setPreferences", () => {
	it("start empty (the defaults) and keep the whole set saved", async () => {
		const ctx = await createUserAndLogin();
		const client = createRouterClient(notificationsRouter, { context: ctx });
		expect(await client.preferences()).toEqual({ preferences: {}, canEmail: true });

		const chosen = { journal_entry_created: { push: false, email: true } };
		expect(await client.setPreferences({ preferences: chosen })).toEqual({
			preferences: chosen,
			canEmail: true,
		});
		expect(await client.preferences()).toEqual({ preferences: chosen, canEmail: true });
		const row = await db.users.find(ctx.user.id).select("notificationPrefs").take();
		expect(row.notificationPrefs).toEqual(chosen);
	});

	it("say an unverified address cannot be emailed", async () => {
		const ctx = await createUserAndLogin({}, { verified: false });
		const client = createRouterClient(notificationsRouter, { context: ctx });
		expect((await client.preferences()).canEmail).toBe(false);
	});

	it("refuse unknown kinds and channels", async () => {
		const ctx = await createUserAndLogin();
		const client = createRouterClient(notificationsRouter, { context: ctx });
		await expect(
			client.setPreferences({
				// @ts-expect-error: not a kind
				preferences: { nonsense: { push: true } },
			}),
		).rejects.toMatchObject({ status: 400 });
	});

	it("are refused without a session", async () => {
		const client = createRouterClient(notificationsRouter);
		await expect(client.preferences()).rejects.toThrow();
	});
});
