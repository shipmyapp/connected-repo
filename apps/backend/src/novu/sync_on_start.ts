import { env } from "@backend/configs/env.config";
import { captureBackendException } from "@backend/utils/backend-error-tracking.utils";
import { logger } from "@backend/utils/logger.utils";
import { bridgeUrlFor, NOVU_CLOUD_API_URL, syncNovuBridge } from "./bridge_sync";
import { decideNovuSync, recordNovuSync } from "./sync_state";

/**
 * Novu calls the bridge back on its public URL, which reaches this process
 * only once the proxy routes to it: the first try waits 8 s, and a failed one
 * is tried again at 30 s and 2 min before giving up until the next start.
 * From Kosh 27a82b3.
 */
export const SYNC_RETRY_DELAYS_MS = [8_000, 30_000, 120_000] as const;

type Wait = (ms: number) => Promise<void>;
const sleep: Wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * One start's sync (root ADR-059): ask whether the code changed since the last
 * sync (`decideNovuSync`), and only then make the one sync request, retried.
 * Never throws; every outcome is logged.
 */
export const syncNovuWorkflowsOnStart = async (
	deps: {
		decide?: typeof decideNovuSync;
		sync?: typeof syncNovuBridge;
		record?: typeof recordNovuSync;
		wait?: Wait;
	} = {},
): Promise<"skipped" | "synced" | "failed"> => {
	const {
		decide = decideNovuSync,
		sync = syncNovuBridge,
		record = recordNovuSync,
		wait = sleep,
	} = deps;
	const secretKey = env.NOVU_SECRET_KEY;
	if (!secretKey) return "skipped";
	const apiUrl = env.NOVU_API_URL ?? NOVU_CLOUD_API_URL;
	const bridgeUrl = bridgeUrlFor({
		bridgeUrl: env.NOVU_BRIDGE_URL,
		apiPublicUrl: env.VITE_API_URL,
	});

	const decision = await decide().catch((err: unknown) => {
		logger.error({ err }, "Novu sync decision failed; not syncing");
		return null;
	});
	if (!decision) return "failed";
	if (!decision.shouldSync) {
		logger.info({ reason: decision.reason }, "Novu workflow sync skipped");
		return "skipped";
	}

	let lastError: unknown = null;
	for (const [attempt, delay] of SYNC_RETRY_DELAYS_MS.entries()) {
		await wait(delay);
		logger.info(
			{ bridgeUrl, apiUrl, attempt: attempt + 1, reason: decision.reason },
			"Starting Novu workflow sync",
		);
		try {
			const result = await sync({ apiUrl, bridgeUrl, secretKey });
			logger.info({ status: result.status }, "Novu workflow sync completed");
			await record(decision.fingerprint).catch((err: unknown) =>
				logger.error({ err }, "Novu sync done but not recorded; the next start syncs again"),
			);
			return "synced";
		} catch (err) {
			lastError = err;
			logger.warn({ err, attempt: attempt + 1 }, "Novu workflow sync failed");
		}
	}
	logger.error(
		{ bridgeUrl, apiUrl },
		"Novu workflow sync failed; new or changed workflows wait for the next start (or yarn novu:sync)",
	);
	// Until a sync lands, a trigger for a new workflow is refused: worth an issue, not just a log line.
	captureBackendException(lastError, { captureAll: true, tags: { handler: "novu.sync" } });
	return "failed";
};

/** At start, in the background: never holds the listen. */
export const syncNovuWorkflowsInBackground = (): void => {
	void syncNovuWorkflowsOnStart();
};
