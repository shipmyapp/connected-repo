import { createHash } from "node:crypto";
import { env, isTest } from "@backend/configs/env.config";
import { checkAndRecordRateLimit } from "@backend/modules/system/services/rate_limit.service";
import { logger } from "@backend/utils/logger.utils";

type Budget = { limit: number; windowSeconds: number };

/**
 * The password door's Better Auth endpoints and what each may take, per
 * email address and per client address (ADR-016, ADR-020, ADR-025). Better
 * Auth's own limiter (per process, in memory, off under test) stays as a
 * burst guard; these are the app's Redis buckets, shared by every replica.
 * They fail open like every other limit: with Redis down, Better Auth's
 * limiter still bounds sign-in attempts per address.
 */
export const AUTH_ATTEMPT_LIMITS = {
	// Password guessing on one account, and one network trying many.
	"/sign-in/email": {
		name: "sign-in",
		perEmail: { limit: 10, windowSeconds: 15 * 60 },
		perIp: { limit: 30, windowSeconds: 15 * 60 },
	},
	// Each one sends a confirmation email in production.
	"/sign-up/email": {
		name: "sign-up",
		perEmail: { limit: 3, windowSeconds: 3600 },
		perIp: { limit: 10, windowSeconds: 3600 },
	},
	// Each one emails a link to the address: an inbox is not a target.
	"/request-password-reset": {
		name: "reset",
		perEmail: { limit: 3, windowSeconds: 3600 },
		perIp: { limit: 10, windowSeconds: 3600 },
	},
	"/send-verification-email": {
		name: "verify-resend",
		perEmail: { limit: 3, windowSeconds: 3600 },
		perIp: { limit: 10, windowSeconds: 3600 },
	},
} as const satisfies Record<string, { name: string; perEmail: Budget; perIp: Budget }>;

type LimitedPath = keyof typeof AUTH_ATTEMPT_LIMITS;

const isLimitedPath = (path: string): path is LimitedPath => path in AUTH_ATTEMPT_LIMITS;

/** A hash, so no address is kept in Redis. */
const emailKey = (email: string) =>
	createHash("sha256").update(email.trim().toLowerCase()).digest("hex").slice(0, 32);

/**
 * Charges one attempt to the address and to the client address for a
 * limited path. Returns the seconds to wait when either is spent, else null.
 * The browser tests sign every test user in from one address, so under the
 * e2e server the per-IP buckets are skipped; the per-address ones still run.
 */
export async function chargeAuthAttempt(input: {
	path: string;
	email: unknown;
	ip: string | null;
}): Promise<number | null> {
	if (!isLimitedPath(input.path)) return null;
	const rule = AUTH_ATTEMPT_LIMITS[input.path];
	const checks: Promise<{ allowed: boolean; retryAfterSeconds: number }>[] = [];
	if (typeof input.email === "string" && input.email.trim()) {
		const { limit, windowSeconds } = rule.perEmail;
		checks.push(
			checkAndRecordRateLimit(
				`auth:${rule.name}:email:${emailKey(input.email)}`,
				limit,
				windowSeconds,
			),
		);
	}
	if (input.ip && !(isTest && env.IS_E2E_TEST)) {
		const { limit, windowSeconds } = rule.perIp;
		checks.push(checkAndRecordRateLimit(`auth:${rule.name}:ip:${input.ip}`, limit, windowSeconds));
	}
	const refused = (await Promise.all(checks)).filter((r) => !r.allowed);
	if (refused.length === 0) return null;
	logger.warn({ path: input.path }, "[rateLimit] auth attempt refused");
	return Math.max(...refused.map((r) => r.retryAfterSeconds));
}
