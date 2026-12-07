import { describe, expect, it } from "vitest";
import { keyboardInsetFor, keyboardInsetOf } from "./use_keyboard_inset";

describe("keyboardInsetOf", () => {
	it("is the gap left under the visible part of the page", () => {
		expect(keyboardInsetOf(800, { height: 500, offsetTop: 0 })).toBe(300);
	});

	it("discounts a page the browser has scrolled up to keep the field in view", () => {
		expect(keyboardInsetOf(800, { height: 500, offsetTop: 120 })).toBe(180);
	});

	it("is zero when nothing covers the page, and never negative", () => {
		expect(keyboardInsetOf(800, { height: 800, offsetTop: 0 })).toBe(0);
		expect(keyboardInsetOf(800, { height: 820, offsetTop: 0 })).toBe(0);
	});
});

describe("keyboardInsetFor", () => {
	it("takes an address bar sliding away for chrome, not a keyboard", () => {
		expect(keyboardInsetFor(800, { height: 744, offsetTop: 0 })).toBe(0);
		expect(keyboardInsetFor(800, { height: 480, offsetTop: 0 })).toBe(320);
	});
});
