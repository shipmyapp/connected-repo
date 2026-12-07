import { expect, type Page, test } from "@playwright/test";

test.describe("Authentication", () => {
	test("redirects unauthenticated users to login from dashboard", async ({ page }) => {
		await page.goto("/dashboard");
		await page.waitForURL("**/auth/login");
		await expect(page.locator("h3")).toContainText("Welcome");
	});

	test("login page loads with Google sign-in button", async ({ page }) => {
		await page.goto("/auth/login");
		await expect(page.locator("h3")).toContainText("Welcome");
		await expect(page.locator("text=Continue with Google")).toBeVisible();
		await expect(page.locator("text=Continue with Google")).toBeEnabled();
	});

	test("login page shows error message for OAuth failure", async ({ page }) => {
		await page.goto("/auth/login?error=oauth_failed");
		await expect(page.locator("text=Authentication failed. Please try again.")).toBeVisible();
	});

	test("successful login redirects to dashboard", async ({ page }) => {
		// Start at login page
		await page.goto("/auth/login");

		// Every page load the sign-in starts, and any that were cut off by
		// another: the sign-in makes exactly one, to the dashboard.
		const documentLoads: string[] = [];
		const abortedLoads: string[] = [];
		page.on("request", (request) => {
			if (request.isNavigationRequest()) documentLoads.push(new URL(request.url()).pathname);
		});
		page.on("requestfailed", (request) => {
			if (request.isNavigationRequest()) {
				abortedLoads.push(`${request.url()} ${request.failure()?.errorText ?? ""}`);
			}
		});

		// Click the login button (shows "Continue with Google" but uses password login in test mode)
		await page.locator("text=Continue with Google").click();

		// Wait for redirect
		await page.waitForURL(/\/(dashboard|journal-entries\/new)/);

		// Verify user is authenticated by checking for the profile link
		await expect(page.getByRole("link", { name: "Profile and settings" })).toBeVisible();
		expect(abortedLoads).toEqual([]);
		expect(documentLoads).toEqual(["/dashboard"]);
	});
});

// Email and password (ADR-020; from Kosh 0532177). Test mode asks no
// confirmation; the reset link is read from the test-only outbox.
const API = process.env.VITE_API_URL ?? "http://localhost:3001";

test.describe("Email and password", () => {
	test("a new account signs in, and a reset ends every session", async ({ page, browser }) => {
		const email = `pw-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
		const password = "a-long-enough-password";
		const newPassword = "another-long-password";
		const signIn = async (target: Page, withPassword: string) => {
			await target.goto("/auth/login");
			await target.getByLabel(/^Email/).fill(email);
			await target.getByLabel(/^Password/).fill(withPassword);
			await target.getByRole("button", { name: "Sign in", exact: true }).click();
		};

		// Create the account: in at once.
		await page.goto("/auth/login");
		await page.getByRole("button", { name: "Create an account" }).click();
		await page.getByLabel(/^Your name/).fill("Pat Doe");
		await page.getByLabel(/^Email/).fill(email);
		await page.getByLabel(/^Password/).fill(password);
		await page.getByRole("button", { name: "Create account", exact: true }).click();
		await page.waitForURL(/\/(dashboard|journal-entries\/new)/);

		// Another browser: a wrong password is refused, the right one lets in.
		const other = await browser.newContext();
		const second = await other.newPage();
		await signIn(second, "not-the-password");
		await expect(second.getByRole("alert")).toContainText("That email and password don't match.");
		await signIn(second, password);
		await second.waitForURL(/\/(dashboard|journal-entries\/new)/);

		// Signed out: ask for a new password. The answer names no account.
		const signedOut = await browser.newContext();
		const third = await signedOut.newPage();
		await third.goto("/auth/login");
		await third.getByRole("button", { name: "Forgot password?" }).click();
		await third.getByLabel(/^Email/).fill(email);
		await third.getByRole("button", { name: "Email me a link" }).click();
		await expect(third.getByRole("status")).toContainText(`If ${email} has an account`);

		const outbox = await third.request.get(
			`${API}/api/test/auth-emails?to=${encodeURIComponent(email)}&kind=reset`,
		);
		expect(outbox.ok()).toBe(true);
		const { url }: { url: string } = await outbox.json();
		await third.goto(url);
		await third.waitForURL(/\/auth\/reset-password\?token=/);
		await third.getByLabel(/^New password/).fill(newPassword);
		await third.getByLabel(/^The same password again/).fill(newPassword);
		await third.getByRole("button", { name: "Save password" }).click();
		await third.waitForURL(/\/auth\/login\?reset=done/);
		await expect(third.getByRole("status")).toContainText("Your password is changed");

		// Both earlier sessions ended on the server.
		for (const signedIn of [page, second]) {
			const session = await signedIn.request.get(
				`${API}/api/auth/get-session?disableCookieCache=true`,
			);
			expect(await session.json()).toBeNull();
		}

		// The link works once; the old password no longer, the new one does.
		await third.goto(url);
		await expect(third.getByRole("alert")).toContainText(
			"This link has expired or was already used.",
		);
		await signIn(third, password);
		await expect(third.getByRole("alert")).toContainText("That email and password don't match.");
		await signIn(third, newPassword);
		await third.waitForURL(/\/(dashboard|journal-entries\/new)/);

		await other.close();
		await signedOut.close();
	});
});
