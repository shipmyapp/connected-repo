import { beforeAll, describe, expect, it, vi } from "vitest";
import type { reportTaskFailures as ReportTaskFailures } from "./task_failures";

const capture = vi.hoisted(() => vi.fn());
vi.mock("@backend/utils/backend-error-tracking.utils", () => ({
	captureBackendException: capture,
}));

// Tests run side by side: each asserts on its own error, never on a cleared mock.
describe("reportTaskFailures", () => {
	// The test setup already loaded the app (and this module) with the real
	// error tracking: load a fresh copy that sees the mock above.
	let reportTaskFailures: typeof ReportTaskFailures;
	beforeAll(async () => {
		vi.resetModules();
		({ reportTaskFailures } = await import("./task_failures.js"));
	});

	it("reports a failed attempt with the task's tags and rethrows it for the retry", async () => {
		const boom = new Error("novu unreachable");
		const handler = reportTaskFailures(
			"user.deleted",
			async (_props: { input: { userId: string } }) => {
				throw boom;
			},
			{ tags: (input) => ({ user_id: input.userId }) },
		);

		await expect(handler({ input: { userId: "u1" } })).rejects.toBe(boom);
		expect(capture).toHaveBeenCalledWith(boom, {
			captureAll: true,
			tags: { handler: "user.deleted", user_id: "u1" },
		});
	});

	it("retries an expected failure without reporting it", async () => {
		const refused = new Error("subscriber endpoint answered 503");
		const handler = reportTaskFailures(
			"webhook",
			async (_props: { input: null }) => {
				throw refused;
			},
			{ expected: (error) => error === refused },
		);

		await expect(handler({ input: null })).rejects.toBe(refused);
		expect(capture).not.toHaveBeenCalledWith(refused, expect.anything());
	});

	it("passes a successful run through", async () => {
		const run = vi.fn(async (_props: { input: number }) => {});
		await reportTaskFailures("t", run)({ input: 1 });
		expect(run).toHaveBeenCalledWith({ input: 1 });
	});
});
