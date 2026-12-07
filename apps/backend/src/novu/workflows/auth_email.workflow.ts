// Kept in step with the Novu dashboard (newer updatedAt wins at boot). Before editing this workflow, run `yarn novu:status` (skill novu-pull); a hand edit sets updatedAt to now.
import type { CodeWorkflow } from "@backend/novu/code_workflow";

export const authEmailWorkflow: CodeWorkflow = {
	updatedAt: "2026-12-07T09:09:00.000Z",
	definition: () => ({
		workflowId: "auth-email",
		name: "Sign-in emails",
		description: "Confirm the email address of a password sign-up, or set a new password. One-hour links.",
		active: true,
		payloadSchema: {
			type: "object",
			properties: {
				kind: {
					type: "string",
					enum: [
						"verify",
						"reset",
					],
				},
				url: {
					type: "string",
				},
				name: {
					type: "string",
				},
				appName: {
					type: "string",
				},
			},
			required: [
				"kind",
				"url",
				"appName",
			],
		},
		isTranslationEnabled: false,
		severity: "none",
		source: "dashboard",
		steps: [
			{
				stepId: "send-email",
				name: "Email",
				type: "email",
				controlValues: {
					subject: "{% if payload.kind == \"reset\" %}Set a new {{payload.appName}} password{% else %}Confirm your email for {{payload.appName}}{% endif %}",
					body: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e3e5e8;border-radius:10px;">
	<tr><td style="padding:32px 40px 36px;font-size:15px;line-height:23px;color:#1f2328;">
{% if payload.kind == "reset" %}<h1 style="margin:0 0 16px;font-size:24px;line-height:30px;font-weight:600;color:#1f2328;">Set a new password</h1>
<p style="margin:0 0 24px;">Hi{% if payload.name %} {{payload.name | escape}}{% endif %}, someone asked to set a new password for the {{payload.appName | escape}} account with this email address. Setting one signs you out everywhere else.</p>
<p style="margin:0 0 24px;"><a href="{{payload.url | escape}}" style="display:inline-block;background:#0069d9;color:#ffffff;text-decoration:none;font-size:15px;line-height:20px;font-weight:600;padding:12px 22px;border-radius:6px;">Set a new password</a></p>
<p style="margin:0;color:#57606a;">The link works for one hour. If it wasn't you, ignore this email: your password stays as it is.</p>{% else %}<h1 style="margin:0 0 16px;font-size:24px;line-height:30px;font-weight:600;color:#1f2328;">Confirm your email</h1>
<p style="margin:0 0 24px;">Hi{% if payload.name %} {{payload.name | escape}}{% endif %}, confirm this address to finish creating your {{payload.appName | escape}} account.</p>
<p style="margin:0 0 24px;"><a href="{{payload.url | escape}}" style="display:inline-block;background:#0069d9;color:#ffffff;text-decoration:none;font-size:15px;line-height:20px;font-weight:600;padding:12px 22px;border-radius:6px;">Confirm my email</a></p>
<p style="margin:0;color:#57606a;">The link works for one hour. If you didn't sign up, ignore this email: nothing happens until the address is confirmed.</p>{% endif %}
	</td></tr>
</table>`,
					editorType: "html",
					disableOutputSanitization: false,
					layoutId: "app",
				},
			},
		],
	}),
};
