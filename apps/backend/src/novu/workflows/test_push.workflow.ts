import { env } from "@backend/configs/env.config";
import { workflow } from "@novu/framework";
import { fcmTapTo } from "../lib/push";

/** A super-admin's check that push and the Inbox are wired (`notifications.testSendPush`). */
export const testPushWorkflow = workflow(
	"test-push",
	async ({ step, payload }) => {
		await step.push("send-push", async () => ({ subject: payload.title, body: payload.body }), {
			providers: fcmTapTo({ path: "/", url: new URL(env.WEBAPP_URL).origin }),
		});
		await step.inApp("send-in-app", async () => ({ subject: payload.title, body: payload.body }));
	},
	{
		payloadSchema: {
			type: "object",
			properties: {
				title: { type: "string" },
				body: { type: "string" },
			},
			required: ["title", "body"],
			additionalProperties: false,
		} as const,
		name: "Test push",
		description: "Super-admin check that push and the Inbox are wired.",
	},
);
