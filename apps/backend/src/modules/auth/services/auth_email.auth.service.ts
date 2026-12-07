import { isDev, isProd, isStaging } from "@backend/configs/env.config";
import { novu } from "@backend/configs/novu.config";
import { queueNotification } from "@backend/modules/notifications/services/dispatch.notifications.service";
import { logger } from "@backend/utils/logger.utils";
import { DEFAULT_APP_BRAND } from "@connected-repo/zod-schemas/tenant.utils";
import { recordAuthEmail } from "./auth_email_outbox.auth.service";

/** `verify`: confirm the address of a password sign-up. `reset`: set a new password. */
export type AuthEmailKind = "verify" | "reset";

/** The Novu workflow (`novu/workflows/auth_email.workflow.ts`). */
export const AUTH_EMAIL_WORKFLOW_ID = "auth-email";

/**
 * Sends a sign-in email (Better Auth's `sendVerificationEmail` and
 * `sendResetPassword`) through the app's one notification path: a
 * `notification_dispatch` task, then the Novu workflow `auth-email` with
 * `{ kind, url, name, appName }`. Never throws: Better Auth answers a reset
 * request the same whether or not the address has an account.
 *
 * The link is as good as a password for an hour. Under NODE_ENV=test it is
 * kept in the in-memory outbox for the tests; in development without Novu it
 * is logged so a developer can follow it; anywhere public it is never logged.
 */
export async function sendAuthEmail(input: {
	kind: AuthEmailKind;
	user: { id: string; email: string; name: string };
	url: string;
}): Promise<void> {
	const { kind, user, url } = input;
	recordAuthEmail(user.email, { kind, url });
	if (!novu) {
		if (isProd || isStaging) {
			logger.error(
				{ kind, userId: user.id },
				"Sign-in email not sent: Novu is not configured (NOVU_SECRET_KEY)",
			);
		} else if (isDev) {
			logger.info({ kind, url }, "Sign-in email (Novu is not configured): follow this link");
		}
	}
	await queueNotification({
		workflowId: AUTH_EMAIL_WORKFLOW_ID,
		to: { subscriberId: user.id, email: user.email, firstName: user.name || undefined },
		payload: {
			kind,
			url,
			...(user.name ? { name: user.name } : {}),
			appName: DEFAULT_APP_BRAND.appName,
		},
	});
}
