import { workflow } from "@novu/framework";
import { appEmail, emailCard } from "../lib/layout";

/**
 * The emails of password sign-in (root ADR-020): confirm the address of a new
 * password account, or set a new password. Both links work for one hour. Goes
 * to the address, not an account's choices: a person cannot sign in without it.
 */
export const authEmailWorkflow = workflow(
	"auth-email",
	async ({ step, payload, subscriber }) => {
		const hi = `Hi${payload.name ? ` ${payload.name}` : ""}`;
		const reset = payload.kind === "reset";
		await step.email("send-email", async () => ({
			subject: reset
				? `Set a new ${payload.appName} password`
				: `Confirm your email for ${payload.appName}`,
			body: appEmail({
				content: emailCard(
					reset
						? {
								title: "Set a new password",
								paragraphs: [
									`${hi}, someone asked to set a new password for the ${payload.appName} account with this email address. Setting one signs you out everywhere else.`,
									"The link works for one hour. If it wasn't you, ignore this email: your password stays as it is.",
								],
								button: { url: payload.url, label: "Set a new password" },
							}
						: {
								title: "Confirm your email",
								paragraphs: [
									`${hi}, confirm this address to finish creating your ${payload.appName} account.`,
									"The link works for one hour. If you didn't sign up, ignore this email: nothing happens until the address is confirmed.",
								],
								button: { url: payload.url, label: "Confirm my email" },
							},
				),
				recipientEmail: subscriber.email,
			}),
		}));
	},
	{
		payloadSchema: {
			type: "object",
			properties: {
				kind: { type: "string", enum: ["verify", "reset"] },
				url: { type: "string" },
				name: { type: "string" },
				appName: { type: "string" },
			},
			required: ["kind", "url", "appName"],
			additionalProperties: false,
		} as const,
		name: "Sign-in emails",
		description:
			"Confirm the email address of a password sign-up, or set a new password. One-hour links.",
	},
);
