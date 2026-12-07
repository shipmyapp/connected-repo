import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { novu } from "@backend/configs/novu.config";
import { db } from "@backend/db/db";
import { logger } from "@backend/utils/logger.utils";
import { novuWorkflows } from "./workflows/index";

/**
 * When a start publishes the workflows to Novu (root ADR-059; MyPropInfo's
 * owner decided it on 2026-11-05, Kosh b8d1ae1 ported it): only when the
 * workflow code changed since the last successful sync, or when Novu lacks one
 * of them (a new Novu environment, a workflow deleted there). Otherwise an
 * edit made in the Novu dashboard survives every restart; it is overwritten
 * only by the next sync of changed code (so pull it into code first:
 * `novu:pull`, skill `novu-pull`).
 *
 * The fingerprint is a hash of every file the workflows are built from
 * (`novu/workflows/`, `novu/lib/`), tests left out: the same for the same
 * build on every machine (`dist` in production, `src` under `yarn dev`). The
 * last synced one is the `novu_sync_state` row `workflows`.
 */
const STATE_ID = "workflows";
const SOURCE_DIRS = ["workflows", "lib"];
const SOURCE_FILE = /\.(ts|js|mjs|cjs)$/;
const NOT_SOURCE = /(\.test\.|\.d\.ts$|\.map$)/;

const filesUnder = (dir: string): string[] =>
	(existsSync(dir) ? readdirSync(dir) : []).flatMap((name) => {
		const full = path.join(dir, name);
		if (statSync(full).isDirectory()) return filesUnder(full);
		return SOURCE_FILE.test(name) && !NOT_SOURCE.test(name) ? [full] : [];
	});

/** One hash over the workflows' own source, stable across machines for the same code. */
export const workflowCodeFingerprint = (root: string = __dirname): string => {
	const hash = createHash("sha256");
	const files = SOURCE_DIRS.flatMap((dir) => filesUnder(path.join(root, dir)))
		.map((file) => ({ file, relative: path.relative(root, file).split(path.sep).join("/") }))
		.sort((a, b) => a.relative.localeCompare(b.relative));
	for (const { file, relative } of files) {
		hash.update(relative);
		hash.update("\0");
		hash.update(readFileSync(file));
		hash.update("\0");
	}
	return hash.digest("hex");
};

export type SyncDecision = { shouldSync: boolean; reason: string; fingerprint: string };

/**
 * The rule, pure: sync when Novu cannot be asked, lacks a workflow the code
 * has, has never been synced from here, or was synced from other code.
 */
export const syncDecision = (input: {
	fingerprint: string;
	last: { fingerprint: string; syncedAt: number } | null;
	/** Workflow ids Novu has; null when it could not be asked. */
	inNovu: ReadonlySet<string> | null;
	inCode: readonly string[];
}): SyncDecision => {
	const { fingerprint, last, inNovu, inCode } = input;
	if (!inNovu)
		return {
			shouldSync: true,
			reason: "Novu could not be asked which workflows it has",
			fingerprint,
		};
	const missing = inCode.filter((id) => !inNovu.has(id));
	if (missing.length > 0)
		return { shouldSync: true, reason: `missing in Novu: ${missing.join(", ")}`, fingerprint };
	if (!last) return { shouldSync: true, reason: "no sync recorded yet", fingerprint };
	if (last.fingerprint !== fingerprint)
		return { shouldSync: true, reason: "workflow code changed", fingerprint };
	return {
		shouldSync: false,
		reason: `code unchanged since ${new Date(last.syncedAt).toISOString()}; dashboard edits kept`,
		fingerprint,
	};
};

/** The workflow ids Novu has in this environment, or null when it cannot be asked. */
const workflowIdsInNovu = async (): Promise<Set<string> | null> => {
	if (!novu) return null;
	try {
		const ids = new Set<string>();
		for (let offset = 0; ; offset += 100) {
			const page = await novu.workflows.list({ limit: 100, offset });
			for (const workflow of page.result.workflows) ids.add(workflow.workflowId);
			if (page.result.workflows.length < 100) break;
		}
		return ids;
	} catch (err) {
		logger.warn({ err }, "Novu workflow list failed; syncing to be safe");
		return null;
	}
};

export const decideNovuSync = async (): Promise<SyncDecision> => {
	const [last, inNovu] = await Promise.all([
		db.novuSyncState.find(STATE_ID).select("fingerprint", "syncedAt").takeOptional(),
		workflowIdsInNovu(),
	]);
	return syncDecision({
		fingerprint: workflowCodeFingerprint(),
		last: last ?? null,
		inNovu,
		inCode: novuWorkflows.map((workflow) => workflow.id),
	});
};

export const recordNovuSync = async (fingerprint: string, now = Date.now()): Promise<void> => {
	await db.novuSyncState
		.create({ id: STATE_ID, fingerprint, syncedAt: now })
		.onConflict("id")
		.merge(["fingerprint", "syncedAt"]);
};
