import { COMPAT_SHIMS } from "@backend/configs/compat.config";
import { env } from "@backend/configs/env.config";
import { logger } from "@backend/utils/logger.utils";
import { type CompatShim, overdueShims } from "@connected-repo/zod-schemas/devices/app_build.rules";
import * as Sentry from "@sentry/node";

/**
 * At start: a compatibility shim kept past its last day is said once per process, in the log and
 * in Sentry (root ADR-056), beside the contract test that fails for it, so it is removed and the
 * minimum build raised (`configs/compat.config.ts`).
 */
export const reportOverdueShims = (
	shims: readonly CompatShim[] = COMPAT_SHIMS,
	now = Date.now(),
): void => {
	const overdue = overdueShims(shims, now);
	if (overdue.length === 0) return;
	logger.warn({ overdue }, "Compatibility shims kept past their last day");
	if (!env.SENTRY_DSN || !Sentry.isInitialized()) return;
	Sentry.captureMessage(
		`Compatibility shims past their last day: ${overdue.map((shim) => shim.what).join("; ")}`,
		{ level: "warning", tags: { handler: "compat" }, extra: { overdue } },
	);
};
