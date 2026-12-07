// @vitest-environment jsdom
import { cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { scrollToShow, useFocusedFieldVisible, visibleBand } from "./use-focused-field-visible";

const band = { top: 72, bottom: 400 };

describe("scrollToShow", () => {
	it("leaves a field already in the visible band alone", () => {
		expect(scrollToShow({ top: 200, bottom: 248 }, band)).toBe(0);
	});

	it("brings a field under the keyboard up to the middle of the band", () => {
		expect(scrollToShow({ top: 600, bottom: 648 }, band)).toBe(388);
	});

	it("brings a field above the band down", () => {
		expect(scrollToShow({ top: 20, bottom: 68 }, band)).toBe(-192);
	});

	it("shows the top of a field taller than the band", () => {
		expect(scrollToShow({ top: 500, bottom: 1000 }, band)).toBe(428);
	});
});

describe("visibleBand", () => {
	it("leaves out the keyboard and the room kept for bars", () => {
		expect(visibleBand({ offsetTop: 0, height: 500 }, 844)).toEqual({ top: 72, bottom: 396 });
	});

	it("follows a visual viewport the browser has scrolled", () => {
		expect(visibleBand({ offsetTop: 100, height: 500 }, 844)).toEqual({ top: 172, bottom: 496 });
	});

	it("keeps half the room each way when the visible part is very short", () => {
		expect(visibleBand({ offsetTop: 0, height: 250 }, 390)).toEqual({ top: 36, bottom: 198 });
	});

	it("uses the window without a visual viewport", () => {
		expect(visibleBand(null, 844)).toEqual({ top: 72, bottom: 740 });
	});
});

describe("useFocusedFieldVisible", () => {
	let isTouch = true;
	const scrollBy = vi.fn();

	beforeEach(() => {
		vi.useFakeTimers();
		isTouch = true;
		scrollBy.mockReset();
		vi.stubGlobal("matchMedia", (query: string) => ({
			matches: query === "(pointer: coarse)" ? isTouch : false,
			media: query,
			addEventListener: () => {},
			removeEventListener: () => {},
		}));
		Object.defineProperty(window, "innerHeight", { configurable: true, value: 500 });
		document.documentElement.scrollBy = scrollBy;
	});

	afterEach(() => {
		cleanup();
		vi.useRealTimers();
		vi.unstubAllGlobals();
		document.body.innerHTML = "";
	});

	/** A field below the visible band (500 tall, 104 kept for actions). */
	const lowField = () => {
		const input = document.createElement("input");
		input.getBoundingClientRect = () => DOMRect.fromRect({ x: 0, y: 600, width: 200, height: 48 });
		document.body.append(input);
		return input;
	};

	it("scrolls a field the keyboard would hide into view on focus, and again as it settles", () => {
		renderHook(() => useFocusedFieldVisible());
		const input = lowField();
		input.focus();
		vi.advanceTimersByTime(40);
		expect(scrollBy).toHaveBeenCalledTimes(1);
		expect(scrollBy).toHaveBeenCalledWith({ top: 390, behavior: "smooth" });
		vi.advanceTimersByTime(280);
		expect(scrollBy).toHaveBeenCalledTimes(2);
	});

	it("does nothing on a screen without touch", () => {
		isTouch = false;
		renderHook(() => useFocusedFieldVisible());
		lowField().focus();
		vi.advanceTimersByTime(400);
		expect(scrollBy).not.toHaveBeenCalled();
	});

	it("leaves checkboxes and buttons alone", () => {
		renderHook(() => useFocusedFieldVisible());
		const box = lowField();
		box.type = "checkbox";
		box.focus();
		vi.advanceTimersByTime(400);
		expect(scrollBy).not.toHaveBeenCalled();
	});

	it("stops once the field has lost focus", () => {
		renderHook(() => useFocusedFieldVisible());
		const input = lowField();
		input.focus();
		input.blur();
		vi.advanceTimersByTime(400);
		expect(scrollBy).not.toHaveBeenCalled();
	});

	it("stops listening when unmounted", () => {
		const { unmount } = renderHook(() => useFocusedFieldVisible());
		unmount();
		lowField().focus();
		vi.advanceTimersByTime(400);
		expect(scrollBy).not.toHaveBeenCalled();
	});
});
