import { env } from "@backend/configs/env.config";
import { workflow } from "@novu/framework";
import { appEmail, emailCard } from "../lib/layout";

/**
 * Sent when an Owner or Admin adds someone to a team by email
 * (`queueTeamInvitation`). They open the app with that address to join. Goes
 * to the address, not an account, so no one's notification choices apply.
 */
export const teamInvitationWorkflow = workflow(
	"team-invitation",
	async ({ step, payload, subscriber }) => {
		await step.email("send-email", async () => ({
			subject: `${payload.inviterName} added you to ${payload.teamName}`,
			body: appEmail({
				content: emailCard({
					title: `Join ${payload.teamName}`,
					paragraphs: [
						`Hi${payload.name ? ` ${payload.name}` : ""}, ${payload.inviterName} added you to ${payload.teamName} as ${payload.role}.`,
						`Open ${payload.appName} to join: sign in with Google or Apple using ${payload.email} (or just open it, if you already use it with this address), and ${payload.teamName} is there.`,
					],
					button: {
						url: payload.url || new URL(env.WEBAPP_URL).origin,
						label: `Open ${payload.appName}`,
					},
				}),
				recipientEmail: subscriber.email ?? payload.email,
			}),
		}));
	},
	{
		payloadSchema: {
			type: "object",
			properties: {
				appName: { type: "string" },
				email: { type: "string" },
				inviterName: { type: "string" },
				name: { type: "string" },
				role: { type: "string" },
				teamName: { type: "string" },
				url: { type: "string" },
			},
			required: ["teamName", "role", "inviterName", "email", "url", "appName"],
			additionalProperties: false,
		} as const,
		name: "Team invitation",
		description:
			"Sent when an Owner or Admin adds someone to a team by email. They open the app with that address to join.",
	},
);
