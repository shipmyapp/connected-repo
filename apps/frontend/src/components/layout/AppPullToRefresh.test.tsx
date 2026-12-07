// @vitest-environment jsdom
import { renderWithTheme } from "@frontend/test/render";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({ isStandalone: true }));
const requestSyncNow = vi.hoisted(() => vi.fn(() => Promise.resolve()));

vi.mock("@frontend/lib/device/device-env", () => ({
	getDeviceEnv: () => ({ isStandalone: env.isStandalone }),
}));
vi.mock("@frontend/utils/sync-triggers", () => ({ requestSyncNow }));

import { AppPullToRefresh } from "./AppPullToRefresh";

/** A touch event as the browser sends it, with only what the pull reads. */
const touch = (target: EventTarget, type: string, points: { x: number; y: number }[]) => {
	const event = new Event(type, { bubbles: true });
	Object.defineProperty(event, "touches", {
		value: points.map(({ x, y }) => ({ clientX: x, clientY: y })),
	});
	act(() => {
		target.dispatchEvent(event);
	});
};

/** A finger that goes down on `target` and moves by `dx`, `dy` in a few steps, then lets go. */
const drag = (target: EventTarget, dx: number, dy: number) => {
	touch(target, "touchstart", [{ x: 100, y: 100 }]);
	for (const step of [0.25, 0.5, 1]) {
		touch(target, "touchmove", [{ x: 100 + dx * step, y: 100 + dy * step }]);
	}
	touch(target, "touchend", []);
};

describe("AppPullToRefresh", () => {
	let queryClient: QueryClient;
	let page: HTMLElement;

	beforeEach(() => {
		env.isStandalone = true;
		requestSyncNow.mockClear();
		vi.stubGlobal("matchMedia", (query: string) => ({
			matches: query === "(pointer: coarse)",
			media: query,
			addEventListener: () => {},
			removeEventListener: () => {},
		}));
		queryClient = new QueryClient();
		vi.spyOn(queryClient, "refetchQueries").mockResolvedValue(undefined);
		page = document.createElement("p");
		document.body.append(page);
	});

	afterEach(() => {
		cleanup();
		vi.unstubAllGlobals();
		document.body.innerHTML = "";
	});

	const mount = () =>
		renderWithTheme(
			<QueryClientProvider client={queryClient}>
				<AppPullToRefresh />
			</QueryClientProvider>,
		);

	it("syncs through the DataWorker and refetches the screen when pulled far enough", async () => {
		mount();
		drag(page, 0, 200);
		expect(screen.getByRole("status", { name: "Refreshing" })).toBeTruthy();
		expect(requestSyncNow).toHaveBeenCalledTimes(1);
		expect(queryClient.refetchQueries).toHaveBeenCalledWith({ type: "active" });
		await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
	});

	it("does nothing in a browser tab", () => {
		env.isStandalone = false;
		mount();
		drag(page, 0, 200);
		expect(requestSyncNow).not.toHaveBeenCalled();
	});

	it("does nothing for a short pull", () => {
		mount();
		drag(page, 0, 100);
		expect(requestSyncNow).not.toHaveBeenCalled();
		expect(screen.queryByRole("status")).toBeNull();
	});

	it("leaves a sideways swipe alone", () => {
		mount();
		drag(page, 240, 200);
		expect(requestSyncNow).not.toHaveBeenCalled();
	});

	it("never starts inside a dialog or drawer", () => {
		mount();
		const sheet = document.createElement("div");
		sheet.setAttribute("role", "dialog");
		const field = document.createElement("textarea");
		sheet.append(field);
		document.body.append(sheet);
		drag(field, 0, 200);
		expect(requestSyncNow).not.toHaveBeenCalled();
	});

	it("never starts under an open dialog", () => {
		mount();
		const modal = document.createElement("div");
		modal.setAttribute("aria-modal", "true");
		document.body.append(modal);
		drag(page, 0, 200);
		expect(requestSyncNow).not.toHaveBeenCalled();
	});

	it("leaves a box that is scrolled down to scroll first", () => {
		mount();
		const list = document.createElement("div");
		Object.defineProperty(list, "scrollTop", { value: 120 });
		const row = document.createElement("span");
		list.append(row);
		document.body.append(list);
		drag(row, 0, 200);
		expect(requestSyncNow).not.toHaveBeenCalled();
	});

	it("only at the top of the page", () => {
		Object.defineProperty(window, "scrollY", { configurable: true, value: 300 });
		const scroller = document.scrollingElement;
		if (scroller) Object.defineProperty(scroller, "scrollTop", { configurable: true, value: 300 });
		mount();
		drag(page, 0, 200);
		expect(requestSyncNow).not.toHaveBeenCalled();
		Object.defineProperty(window, "scrollY", { configurable: true, value: 0 });
		if (scroller) Object.defineProperty(scroller, "scrollTop", { configurable: true, value: 0 });
	});
});
