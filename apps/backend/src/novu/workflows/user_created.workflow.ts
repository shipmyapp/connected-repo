import { env } from "@backend/configs/env.config";
import { workflow } from "@novu/framework";
import { fcmTapTo } from "../lib/push";

/**
 * The one-time welcome, from the `user.created` handler
 * (`user_created.notifications.user.ts`) right after the subscriber is made.
 * Sent before anyone could choose anything, so no notification choices apply.
 */
export const userCreatedWorkflow = workflow(
	"user-created",
	async ({ step, payload }) => {
		const subject = payload.name ? `Welcome, ${payload.name}` : "Welcome";
		await step.push("send-push", async () => ({ subject, body: "Your account is ready." }), {
			providers: fcmTapTo({ path: "/profile", url: `${new URL(env.WEBAPP_URL).origin}/profile` }),
		});
		await step.inApp("send-in-app", async () => ({
			subject,
			body: "Your account is ready. Set up your profile next.",
			redirect: { url: "/profile", target: "_self" },
		}));
	},
	{
		payloadSchema: {
			type: "object",
			properties: {
				name: { type: "string" },
			},
			additionalProperties: false,
		} as const,
		name: "Welcome",
		description: "One-time welcome notification sent when a user signs up.",
	},
);
