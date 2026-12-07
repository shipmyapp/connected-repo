import { env } from "@backend/configs/env.config";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SYNC_RETRY_DELAYS_MS, syncNovuWorkflowsOnStart } from "./sync_on_start";

const decision = (shouldSync: boolean) => async () => ({
	shouldSync,
	reason: shouldSync ? "workflow code changed" : "unchanged",
	fingerprint: "fp",
});

describe("the sync at start", () => {
	const wait = vi.fn().mockResolvedValue(undefined);
	const record = vi.fn().mockResolvedValue(undefined);
	const ok = { status: 201, body: "{}" };

	const keyBefore = env.NOVU_SECRET_KEY;
	beforeEach(() => {
		env.NOVU_SECRET_KEY = "secret";
	});
	afterEach(() => {
		env.NOVU_SECRET_KEY = keyBefore;
		vi.restoreAllMocks();
		wait.mockClear();
		record.mockClear();
	});

	it("does nothing without a key", async () => {
		env.NOVU_SECRET_KEY = undefined;
		const sync = vi.fn();
		expect(await syncNovuWorkflowsOnStart({ decide: decision(true), sync, record, wait })).toBe(
			"skipped",
		);
		expect(sync).not.toHaveBeenCalled();
	});

	it("leaves Novu alone when the code is unchanged", async () => {
		const sync = vi.fn();
		expect(await syncNovuWorkflowsOnStart({ decide: decision(false), sync, record, wait })).toBe(
			"skipped",
		);
		expect(sync).not.toHaveBeenCalled();
	});

	it("syncs changed code once and records its fingerprint", async () => {
		const sync = vi.fn().mockResolvedValue(ok);
		expect(await syncNovuWorkflowsOnStart({ decide: decision(true), sync, record, wait })).toBe(
			"synced",
		);
		expect(sync).toHaveBeenCalledTimes(1);
		expect(sync.mock.calls[0]?.[0]).toMatchObject({
			secretKey: "secret",
			bridgeUrl: expect.stringMatching(/\/api\/novu$/),
		});
		expect(wait).toHaveBeenCalledWith(8_000);
		expect(record).toHaveBeenCalledWith("fp");
	});

	it("tries again at 30 s and 2 min, then gives up without recording", async () => {
		const sync = vi.fn().mockRejectedValue(new Error("bridge unreachable"));
		expect(await syncNovuWorkflowsOnStart({ decide: decision(true), sync, record, wait })).toBe(
			"failed",
		);
		expect(sync).toHaveBeenCalledTimes(SYNC_RETRY_DELAYS_MS.length);
		expect(wait.mock.calls.map(([ms]) => ms)).toEqual([8_000, 30_000, 120_000]);
		expect(record).not.toHaveBeenCalled();
	});

	it("records after a retry succeeds", async () => {
		const sync = vi.fn().mockRejectedValueOnce(new Error("not routed yet")).mockResolvedValue(ok);
		expect(await syncNovuWorkflowsOnStart({ decide: decision(true), sync, record, wait })).toBe(
			"synced",
		);
		expect(sync).toHaveBeenCalledTimes(2);
		expect(record).toHaveBeenCalledTimes(1);
	});
});
