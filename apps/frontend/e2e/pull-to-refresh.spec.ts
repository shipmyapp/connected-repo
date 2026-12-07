import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

/**
 * Pull to refresh in the installed app (ADR-F18): a pull at the top of the
 * page forces a DataWorker sync, no reload. The installed app and the touch
 * screen are emulated (display-mode standalone, pointer coarse); the pull is
 * synthetic touch events, which is what the indicator listens to.
 */
test.beforeEach(async ({ context }) => {
	await context.addInitScript(() => {
		const original = window.matchMedia.bind(window);
		window.matchMedia = (query: string) => {
			if (query !== "(display-mode: standalone)" && query !== "(pointer: coarse)")
				return original(query);
			return {
				matches: true,
				media: query,
				onchange: null,
				addListener: () => {},
				removeListener: () => {},
				addEventListener: () => {},
				removeEventListener: () => {},
				dispatchEvent: () => false,
			};
		};
	});
});

/** A finger that touches the page near the top and moves `distance` pixels down, then lets go. */
const pull = (page: Page, distance: number) =>
	page.evaluate((dy) => {
		const send = (type: string, y: number | null) => {
			const event = new Event(type, { bubbles: true });
			Object.defineProperty(event, "touches", {
				value: y === null ? [] : [{ clientX: 120, clientY: y }],
			});
			document.querySelector("main")?.dispatchEvent(event);
		};
		send("touchstart", 150);
		for (const step of [0.25, 0.5, 0.75, 1]) send("touchmove", 150 + dy * step);
		send("touchend", null);
	}, distance);

test("a pull at the top of the installed app syncs now, without a reload", async ({ page }) => {
	const pulls: string[] = [];
	page.on("request", (request) => {
		if (request.url().includes("pullBundles")) pulls.push(request.url());
	});
	await page.goto("/dashboard");
	await expect(page.getByRole("link", { name: "Profile and settings" })).toBeVisible();
	// The first sync after sign-in has run; the next one, inside the two-minute throttle, is ours.
	await expect.poll(() => pulls.length, { timeout: 15_000 }).toBeGreaterThan(0);
	await page.waitForTimeout(1500);
	const before = pulls.length;
	await page.evaluate(() => Reflect.set(window, "__noReload", true));

	// A short pull does nothing.
	await pull(page, 60);
	await page.waitForTimeout(1000);
	expect(pulls.length).toBe(before);

	await pull(page, 220);
	await expect.poll(() => pulls.length, { timeout: 15_000 }).toBeGreaterThan(before);
	// The same page: a reload would have dropped the mark.
	expect(await page.evaluate(() => Reflect.get(window, "__noReload"))).toBe(true);
});
