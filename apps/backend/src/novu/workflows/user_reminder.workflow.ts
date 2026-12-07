import { env } from "@backend/configs/env.config";
import { workflow } from "@novu/framework";
import { fcmTapTo } from "../lib/push";

/** The daily nudge at each time the person chose (`reminder_dispatch` cron). */
export const userReminderWorkflow = workflow(
	"user-reminder",
	async ({ step, payload }) => {
		const subject = payload.title || "Time to journal ✍️";
		const body = payload.body || "Take a moment to log today’s entry.";
		const path = "/journal-entries/new";
		await step.push("send-push", async () => ({ subject, body }), {
			providers: fcmTapTo({ path, url: `${new URL(env.WEBAPP_URL).origin}${path}` }),
		});
		await step.inApp("send-in-app", async () => ({
			subject,
			body,
			redirect: { url: path, target: "_self" },
		}));
	},
	{
		payloadSchema: {
			type: "object",
			properties: {
				title: { type: "string" },
				body: { type: "string" },
				reminderTime: { type: "string" },
			},
			additionalProperties: false,
		} as const,
		name: "Journal Reminder",
		description: "Daily nudge to write a journal entry at the user's chosen time.",
	},
);
