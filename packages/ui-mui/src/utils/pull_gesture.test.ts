import { describe, expect, it } from "vitest";
import { gestureOf, PULL_TRIGGER_PX, pullDistance } from "./pull_gesture";

describe("pullDistance", () => {
	it("damps the finger by half", () => {
		expect(pullDistance(100)).toBe(50);
	});

	it("never goes above the page or past its limit", () => {
		expect(pullDistance(-40)).toBe(0);
		expect(pullDistance(1000)).toBe(96);
	});

	it("needs a pull of twice the trigger to refresh", () => {
		expect(pullDistance(PULL_TRIGGER_PX * 2)).toBe(PULL_TRIGGER_PX);
		expect(pullDistance(PULL_TRIGGER_PX * 2 - 2)).toBeLessThan(PULL_TRIGGER_PX);
	});
});

describe("gestureOf", () => {
	it("waits on a small movement", () => {
		expect(gestureOf(3, 5)).toBe("undecided");
	});

	it("takes a mostly downward movement as a pull", () => {
		expect(gestureOf(4, 20)).toBe("pull");
	});

	it("leaves a sideways swipe alone", () => {
		expect(gestureOf(30, 20)).toBe("other");
		expect(gestureOf(-30, 10)).toBe("other");
	});

	it("leaves a scroll up alone", () => {
		expect(gestureOf(0, -20)).toBe("other");
	});
});
