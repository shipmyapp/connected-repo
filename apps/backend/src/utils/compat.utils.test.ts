import { reportOverdueShims } from "@backend/utils/compat.utils";
import { logger } from "@backend/utils/logger.utils";
import type { CompatShim } from "@connected-repo/zod-schemas/devices/app_build.rules";
import { afterEach, describe, expect, it, vi } from "vitest";

const shim: CompatShim = {
	what: "journal entry `body` kept beside `content`",
	why: "renamed; builds before the rename read `body`",
	where: ["apps/backend/src/modules/journal_entries"],
	removeAfter: "2026-12-03",
	minimumBuildAfter: "2026-11-17T19:47:39Z",
};

describe("reportOverdueShims", () => {
	afterEach(() => vi.restoreAllMocks());

	it("says nothing while every shim is within its last day", () => {
		const warn = vi.spyOn(logger, "warn").mockImplementation(() => undefined);
		reportOverdueShims([shim], Date.parse("2026-12-03T12:00:00Z"));
		expect(warn).not.toHaveBeenCalled();
	});

	it("names a shim kept past its last day", () => {
		const warn = vi.spyOn(logger, "warn").mockImplementation(() => undefined);
		reportOverdueShims([shim], Date.parse("2026-12-04T00:00:01Z"));
		expect(warn).toHaveBeenCalledWith(
			{ overdue: [shim] },
			"Compatibility shims kept past their last day",
		);
	});
});
