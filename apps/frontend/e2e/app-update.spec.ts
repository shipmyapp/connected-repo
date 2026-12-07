import { expect, test } from "./fixtures";

/** What the test build puts on `window` (main.tsx), as far as this spec uses it. */
type NewVersionHook = {
	__testHooks?: {
		newVersion?: {
			setState: (state: {
				stage?: "none" | "downloading" | "ready" | "updating";
				isHeld?: boolean;
			}) => void;
		};
	};
};

test.describe("a new version (root ADR-056)", () => {
	test("the strip takes its own row at the top and pushes the app bar down", async ({ page }) => {
		await page.goto("/dashboard");
		const header = page.locator("header").first();
		await expect(header).toBeVisible();
		await page.waitForFunction(
			() => (window as Window & NewVersionHook).__testHooks?.newVersion != null,
		);

		await page.evaluate(() =>
			(window as Window & NewVersionHook).__testHooks?.newVersion?.setState({
				stage: "ready",
				isHeld: false,
			}),
		);
		const strip = page.getByTestId("update-banner");
		await expect(strip).toContainText("is ready");
		await expect(strip.getByRole("button", { name: "Update" })).toBeVisible();

		const stripBox = await strip.boundingBox();
		const headerBox = await header.boundingBox();
		if (!stripBox || !headerBox) throw new Error("no layout boxes");
		expect(stripBox.y).toBe(0);
		expect(headerBox.y).toBeGreaterThanOrEqual(stripBox.y + stripBox.height - 1);
		const inset = await page.evaluate(() =>
			document.documentElement.style.getPropertyValue("--app-top-inset"),
		);
		expect(inset).toBe(`${Math.round(stripBox.height)}px`);

		// Something in hand: the strip keeps out of the way and gives its row back.
		await page.evaluate(() =>
			(window as Window & NewVersionHook).__testHooks?.newVersion?.setState({ isHeld: true }),
		);
		await expect(strip).toHaveCount(0);
		await expect
			.poll(() =>
				page.evaluate(() => document.documentElement.style.getPropertyValue("--app-top-inset")),
			)
			.toBe("");
	});

	test("/reset comes from the server and keeps what is stored on the device", async ({ page }) => {
		await page.goto("/dashboard");
		await expect(page.locator("header").first()).toBeVisible();
		await page.evaluate(() => localStorage.setItem("e2e.reset.probe", "kept"));
		const databasesBefore = await page.evaluate(async () =>
			(await indexedDB.databases()).map((database) => database.name),
		);

		const response = await page.goto("/reset.html");
		expect(response?.status()).toBe(200);
		expect(await response?.text()).toContain('src="/reset.js"');
		await page.waitForURL((url) => url.pathname !== "/reset.html");

		expect(await page.evaluate(() => localStorage.getItem("e2e.reset.probe"))).toBe("kept");
		const databasesAfter = await page.evaluate(async () =>
			(await indexedDB.databases()).map((database) => database.name),
		);
		expect(databasesAfter).toEqual(expect.arrayContaining(databasesBefore));
	});
});
