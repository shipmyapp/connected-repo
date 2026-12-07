import { env } from "@backend/configs/env.config";
import { workflow } from "@novu/framework";
import { CHANNEL_FLAGS, skipEmail, skipInApp, skipPush } from "../lib/channels";
import { appEmail, emailCard } from "../lib/layout";
import { fcmTapTo } from "../lib/push";

/**
 * The daily nudge at each time the person chose (`reminder_dispatch` cron), on
 * the channels they chose (kind `journal_reminder`).
 */
export const userReminderWorkflow = workflow(
	"user-reminder",
	async ({ step, payload, subscriber }) => {
		const subject = payload.title || "Time to journal ✍️";
		const body = payload.body || "Take a moment to log today’s entry.";
		const path = "/journal-entries/new";
		const origin = new URL(env.WEBAPP_URL).origin;
		await step.push("send-push", async () => ({ subject, body }), {
			skip: skipPush(payload),
			providers: fcmTapTo({ path, url: `${origin}${path}` }),
		});
		await step.inApp(
			"send-in-app",
			async () => ({ subject, body, redirect: { url: path, target: "_self" } }),
			{ skip: skipInApp(payload) },
		);
		await step.email(
			"send-email",
			async () => ({
				subject,
				body: appEmail({
					content: emailCard({
						title: subject,
						paragraphs: [body],
						button: { url: `${origin}${path}`, label: "Write today’s entry" },
					}),
					recipientEmail: subscriber.email,
					settingsUrl: `${origin}/profile/notifications`,
				}),
			}),
			{ skip: skipEmail(payload) },
		);
	},
	{
		payloadSchema: {
			type: "object",
			properties: {
				title: { type: "string" },
				body: { type: "string" },
				reminderTime: { type: "string" },
				...CHANNEL_FLAGS,
			},
			additionalProperties: false,
		} as const,
		name: "Journal Reminder",
		description: "Daily nudge to write a journal entry at the user's chosen time.",
	},
);
