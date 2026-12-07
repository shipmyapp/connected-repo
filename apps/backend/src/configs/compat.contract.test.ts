import { overdueShims } from "@connected-repo/zod-schemas/devices/app_build.rules";
import { describe, expect, it } from "vitest";
import { COMPAT_SHIMS, MINIMUM_APP_BUILD } from "./compat.config";

/** The promise every compatibility shim makes (root ADR-056): it goes on its last day. */
describe("compatibility shims", () => {
	it("are removed by their last day", () => {
		const overdue = overdueShims(COMPAT_SHIMS, Date.now()).map(
			(shim) =>
				`${shim.what}: past ${shim.removeAfter}. Remove it from ${shim.where.join(", ")} and set MINIMUM_APP_BUILD to "${shim.minimumBuildAfter}" (apps/backend/src/configs/compat.config.ts).`,
		);
		expect(overdue).toEqual([]);
	});

	it("each say when they go, where they live and from which build", () => {
		for (const shim of COMPAT_SHIMS) {
			expect(shim.removeAfter).toMatch(/^\d{4}-\d{2}-\d{2}$/);
			expect(Number.isNaN(Date.parse(`${shim.removeAfter}T00:00:00Z`))).toBe(false);
			expect(Number.isNaN(Date.parse(shim.minimumBuildAfter))).toBe(false);
			expect(shim.where.length).toBeGreaterThan(0);
		}
	});

	it("never ask for a build from the future", () => {
		if (MINIMUM_APP_BUILD === null) return;
		expect(Number.isNaN(Date.parse(MINIMUM_APP_BUILD))).toBe(false);
		expect(Date.parse(MINIMUM_APP_BUILD)).toBeLessThanOrEqual(Date.now());
	});
});
