import { env } from "@backend/configs/env.config";
import { workflow } from "@novu/framework";
import { CHANNEL_FLAGS, skipEmail, skipInApp, skipPush } from "../lib/channels";
import { appEmail, emailCard } from "../lib/layout";
import { fcmTapTo } from "../lib/push";

/**
 * A teammate wrote an entry: every other member of the team is told
 * (`journalEntryCreatedFanoutHandler`), on the channels each chose (kind
 * `journal_entry_created`). `appUrl` is the team's own host when it has one.
 */
export const journalEntryCreatedWorkflow = workflow(
	"journal-entry-created",
	async ({ step, payload, subscriber }) => {
		const who = payload.authorName || "A teammate";
		const subject = `${who} wrote an entry`;
		const preview = payload.contentPreview || "Open it to read.";
		const path = `/journal-entries/${payload.entryId}`;
		const origin = new URL(payload.appUrl ?? env.WEBAPP_URL).origin;
		await step.push("send-push", async () => ({ subject, body: preview }), {
			skip: skipPush(payload),
			providers: fcmTapTo({ path, url: `${origin}${path}` }),
		});
		await step.inApp(
			"send-in-app",
			async () => ({ subject, body: preview, redirect: { url: path, target: "_self" } }),
			{ skip: skipInApp(payload) },
		);
		await step.email(
			"send-email",
			async () => ({
				subject,
				body: appEmail({
					content: emailCard({
						title: subject,
						paragraphs: payload.contentPreview ? [payload.contentPreview] : [],
						button: { url: `${origin}${path}`, label: "Read the entry" },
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
				entryId: { type: "string" },
				authorName: { type: "string" },
				contentPreview: { type: "string" },
				appUrl: { type: "string" },
				...CHANNEL_FLAGS,
			},
			required: ["entryId", "authorName"],
			additionalProperties: false,
		} as const,
		name: "Journal Entry Created",
		description: "Notifies team members (excluding the author) when a new journal entry lands.",
	},
);
