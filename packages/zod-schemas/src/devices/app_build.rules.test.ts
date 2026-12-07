import { describe, expect, it } from "vitest";
import { type CompatShim, isBuildTooOld, overdueShims } from "./app_build.rules";

describe("isBuildTooOld", () => {
	const minimum = "2026-11-17T19:47:39Z";

	it("refuses a build made before the minimum", () => {
		expect(isBuildTooOld("2026-11-17T17:35:07Z", minimum)).toBe(true);
	});

	it("serves the minimum itself and anything after, whatever its time zone", () => {
		expect(isBuildTooOld(minimum, minimum)).toBe(false);
		expect(isBuildTooOld("2026-11-19T07:00:00+05:30", minimum)).toBe(false);
		// The same instant as the minimum, written in another zone.
		expect(isBuildTooOld("2026-11-18T01:17:39+05:30", minimum)).toBe(false);
	});

	it("never refuses when either side is missing or unreadable", () => {
		expect(isBuildTooOld(undefined, minimum)).toBe(false);
		expect(isBuildTooOld(null, minimum)).toBe(false);
		expect(isBuildTooOld("", minimum)).toBe(false);
		expect(isBuildTooOld("yesterday", minimum)).toBe(false);
		expect(isBuildTooOld("2026-11-01T00:00:00Z", null)).toBe(false);
		expect(isBuildTooOld("2026-11-01T00:00:00Z", "soon")).toBe(false);
	});
});

describe("overdueShims", () => {
	const shim: CompatShim = {
		what: "a key",
		why: "a rename",
		where: ["somewhere"],
		removeAfter: "2026-12-03",
		minimumBuildAfter: "2026-11-17T19:47:39Z",
	};

	it("keeps a shim through the end of its last day, in UTC", () => {
		expect(overdueShims([shim], Date.parse("2026-12-03T00:00:00Z"))).toEqual([]);
		expect(overdueShims([shim], Date.parse("2026-12-03T23:59:59Z"))).toEqual([]);
	});

	it("names it the day after", () => {
		expect(overdueShims([shim], Date.parse("2026-12-04T00:00:00Z"))).toEqual([shim]);
	});

	it("names only the overdue ones", () => {
		const later: CompatShim = { ...shim, what: "another key", removeAfter: "2027-01-31" };
		expect(overdueShims([shim, later], Date.parse("2026-12-10T12:00:00Z"))).toEqual([shim]);
	});
});
