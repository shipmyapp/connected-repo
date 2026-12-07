import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { db } from "@backend/db/db";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { recordNovuSync, syncDecision, workflowCodeFingerprint } from "./sync_state";
import { novuWorkflows } from "./workflows";

const fixture = (files: Record<string, string>) => {
	const root = mkdtempSync(path.join(tmpdir(), "novu-fp-"));
	mkdirSync(path.join(root, "workflows"));
	mkdirSync(path.join(root, "lib"));
	for (const [name, body] of Object.entries(files)) writeFileSync(path.join(root, name), body);
	return root;
};

const CODE = ["a", "b"];
const FP = "f".repeat(64);

describe("the workflow code's fingerprint", () => {
	it("covers the workflows and their lib, not tests or maps", () => {
		const base = {
			"workflows/a.workflow.js": "export const a = 1;",
			"lib/html.js": "export const b = 2;",
		};
		const one = workflowCodeFingerprint(fixture(base));
		expect(workflowCodeFingerprint(fixture(base))).toBe(one);
		expect(
			workflowCodeFingerprint(
				fixture({ ...base, "workflows/a.test.js": "x", "lib/html.js.map": "y" }),
			),
		).toBe(one);
		expect(
			workflowCodeFingerprint(fixture({ ...base, "lib/html.js": "export const b = 3;" })),
		).not.toBe(one);
	});
});

describe("whether a start syncs", () => {
	it("syncs when Novu cannot be asked, lacks a workflow, or was never synced from here", () => {
		expect(syncDecision({ fingerprint: FP, last: null, inNovu: null, inCode: CODE })).toMatchObject(
			{ shouldSync: true, reason: "Novu could not be asked which workflows it has" },
		);
		expect(
			syncDecision({
				fingerprint: FP,
				last: { fingerprint: FP, syncedAt: 0 },
				inNovu: new Set(["a"]),
				inCode: CODE,
			}),
		).toMatchObject({ shouldSync: true, reason: "missing in Novu: b" });
		expect(
			syncDecision({ fingerprint: FP, last: null, inNovu: new Set(CODE), inCode: CODE }),
		).toMatchObject({ shouldSync: true, reason: "no sync recorded yet" });
	});

	it("syncs changed code, and leaves Novu (and its dashboard edits) alone otherwise", () => {
		const inNovu = new Set([...CODE, "made-in-the-dashboard"]);
		expect(
			syncDecision({
				fingerprint: FP,
				last: { fingerprint: "old", syncedAt: 0 },
				inNovu,
				inCode: CODE,
			}),
		).toMatchObject({ shouldSync: true, reason: "workflow code changed" });
		expect(
			syncDecision({
				fingerprint: FP,
				last: { fingerprint: FP, syncedAt: 0 },
				inNovu,
				inCode: CODE,
			}),
		).toMatchObject({ shouldSync: false });
	});

	it("records the fingerprint it synced, one row", async () => {
		await recordNovuSync("one", 1);
		await recordNovuSync("two", 2);
		expect(await db.novuSyncState.select("id", "fingerprint", "syncedAt")).toEqual([
			{ id: "workflows", fingerprint: "two", syncedAt: 2 },
		]);
	});
});

describe("decideNovuSync, with Novu's API faked", () => {
	const list = vi.fn();
	let decide: typeof import("./sync_state.js").decideNovuSync;
	let record: typeof import("./sync_state.js").recordNovuSync;

	beforeAll(async () => {
		vi.resetModules();
		vi.doMock("@backend/configs/novu.config", () => ({ novu: { workflows: { list } } }));
		vi.doMock("@backend/db/db", () => ({ db }));
		({ decideNovuSync: decide, recordNovuSync: record } = await import("./sync_state.js"));
	});
	afterEach(() => list.mockReset());

	const novuHas = (ids: string[]) =>
		list.mockResolvedValue({ result: { workflows: ids.map((workflowId) => ({ workflowId })) } });

	it("syncs once, then skips while the code is unchanged", async () => {
		novuHas(novuWorkflows.map((workflow) => workflow.id));
		const first = await decide();
		expect(first).toMatchObject({ shouldSync: true, reason: "no sync recorded yet" });
		await record(first.fingerprint);
		expect(await decide()).toMatchObject({ shouldSync: false });
	});

	it("syncs when a workflow was deleted in Novu, and when Novu cannot be listed", async () => {
		const [first, ...rest] = novuWorkflows.map((workflow) => workflow.id);
		await record((await decide()).fingerprint);
		novuHas(rest);
		expect(await decide()).toMatchObject({ shouldSync: true, reason: `missing in Novu: ${first}` });
		list.mockRejectedValue(new Error("down"));
		expect((await decide()).shouldSync).toBe(true);
	});
});
