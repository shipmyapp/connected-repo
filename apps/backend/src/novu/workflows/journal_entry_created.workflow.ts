import { env } from "@backend/configs/env.config";
import { workflow } from "@novu/framework";
import { fcmTapTo } from "../lib/push";

/**
 * A teammate wrote an entry: every other member of the team is told
 * (`journalEntryCreatedFanoutHandler`).
 */
export const journalEntryCreatedWorkflow = workflow(
	"journal-entry-created",
	async ({ step, payload }) => {
		const subject = `${payload.authorName || "A teammate"} added a journal entry`;
		const preview = payload.contentPreview || "Tap to read.";
		const path = `/journal-entries/${payload.entryId}`;
		const origin = new URL(env.WEBAPP_URL).origin;
		await step.push("send-push", async () => ({ subject, body: preview }), {
			providers: fcmTapTo({ path, url: `${origin}${path}` }),
		});
		await step.inApp("send-in-app", async () => ({
			subject,
			body: preview,
			redirect: { url: path, target: "_self" },
		}));
	},
	{
		payloadSchema: {
			type: "object",
			properties: {
				entryId: { type: "string" },
				authorName: { type: "string" },
				contentPreview: { type: "string" },
			},
			required: ["entryId", "authorName"],
			additionalProperties: false,
		} as const,
		name: "Journal Entry Created",
		description: "Notifies team members (excluding the author) when a new journal entry lands.",
	},
);
