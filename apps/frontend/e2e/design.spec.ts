import { mkdirSync } from "node:fs";
import path from "node:path";
import type { BrowserContextOptions, Page } from "@playwright/test";
import { auditScreen } from "./design/audit";
import { expect, test } from "./fixtures";
import { setupPwaDismissal } from "./playwright.utils";

/**
 * The app's screens against what a browser can measure of docs/design/direction.md:
 * a phone and a computer, light and dark. A new screen joins SCREENS in the change
 * that adds it.
 *
 *   yarn check:design    builds the app and checks every screen
 *   yarn design:shoot    the same, and keeps a picture of each in docs/design/shots/
 */
interface Screen {
	name: string;
	path: string;
	/** Who is looking: someone with entries (the default), someone new, or nobody. */
	as?: "new" | "signed-out";
	/** What must be on the screen before it is judged. */
	ready: (page: Page) => Promise<void>;
}

const heading = (name: string | RegExp) => (page: Page) =>
	expect(page.getByRole("heading", { name }).first()).toBeVisible();

const ENTRIES = [
	"Finished the first draft of the talk and read it aloud to Maya.",
	"A long walk before breakfast. The harbour was empty and very quiet, and I kept thinking about what to say on Thursday.",
] as const;

const SCREENS: Screen[] = [
	{ name: "sign-in", path: "/auth/login", as: "signed-out", ready: heading(/welcome/i) },
	{ name: "dashboard", path: "/dashboard", ready: heading(/welcome back/i) },
	{ name: "journal", path: "/journal-entries", ready: heading("My Journal") },
	{ name: "journal-empty", path: "/journal-entries", as: "new", ready: heading(/no journal/i) },
	{
		name: "entry",
		path: "/journal-entries",
		ready: async (page) => {
			await page.getByText(ENTRIES[0]).click();
			await expect(page.getByRole("button", { name: "Delete entry" })).toBeVisible();
		},
	},
	{ name: "new-entry", path: "/journal-entries/new", ready: heading(/./) },
	{ name: "profile", path: "/profile", ready: heading("Teams") },
	{ name: "notifications", path: "/profile/notifications", ready: heading(/notif/i) },
	{ name: "sync", path: "/settings/sync", ready: heading(/sync/i) },
	{
		name: "team-settings",
		path: "/profile",
		ready: async (page) => {
			await page.getByRole("link", { name: "Team settings" }).click();
			await heading("Members")(page);
		},
	},
	{
		name: "new-team-dialog",
		path: "/profile",
		ready: async (page) => {
			await page.getByRole("button", { name: "New team" }).click();
			await expect(page.getByRole("dialog", { name: "New team" })).toBeVisible();
		},
	},
];

const SIZES = [
	{ size: 390, viewport: { width: 390, height: 844 }, isPhone: true },
	{ size: 1440, viewport: { width: 1440, height: 900 }, isPhone: false },
];

const SHOTS = process.env.DESIGN_SHOTS ? path.resolve("../../docs/design/shots") : null;

/** Nothing is judged half drawn: skeletons gone, and every transition that ends has ended. */
const settle = async (page: Page) => {
	await expect(page.locator(".MuiSkeleton-root, .MuiCircularProgress-root")).toHaveCount(0);
	await page.waitForFunction(() =>
		document
			.getAnimations()
			.every(
				(a) => a.playState !== "running" || a.effect?.getComputedTiming().endTime === Infinity,
			),
	);
};

test.describe("design", () => {
	// Each screen sets its own size, so one browser project covers them all.
	test.skip(({ isMobile }) => isMobile, "sizes are set per screen");

	type State = BrowserContextOptions["storageState"];
	const signedOut: State = { cookies: [], origins: [] };
	let withEntries: State;
	let brandNew: State;

	test.beforeAll(async ({ browser }) => {
		const signUp = async (entries: readonly string[]) => {
			const context = await browser.newContext({ storageState: signedOut });
			await setupPwaDismissal(context);
			const page = await context.newPage();
			await page.goto("/auth/login");
			await page.getByText("Continue with Google").click();
			await page.waitForURL(/\/(dashboard|journal-entries\/new|legal\/accept)/);
			if (page.url().includes("/legal/accept")) {
				await page.getByRole("button", { name: "Agree and continue" }).click();
			}
			await page.waitForURL(/\/journal-entries\/new/);
			for (const text of entries) {
				await page.goto("/journal-entries/new");
				await page.locator('button[value="free"]').click();
				await page.getByLabel("Your Thoughts").fill(text);
				const saved = page.waitForResponse((r) => /journal/i.test(r.url()) && r.ok());
				await page.getByRole("button", { name: "Save Entry" }).click();
				await saved;
				await expect(page.getByLabel("Your Thoughts")).not.toHaveValue(text);
			}
			const state = await context.storageState();
			await context.close();
			return state;
		};
		[withEntries, brandNew] = await Promise.all([signUp(ENTRIES), signUp([])]);
	});

	test("each check sees its fault, and a sound screen passes", async ({ page }) => {
		const audit = async (body: string) => {
			await page.setContent(`<body style="margin:0;font:16px sans-serif">${body}</body>`);
			return (await page.evaluate(auditScreen, { isPhone: true })).map((f) => f.check);
		};
		const box = "border:1px solid #999;border-radius:8px;padding:16px";
		const faults: Record<string, string> = {
			overflow: '<div style="width:3000px">wide</div>',
			spill: '<div style="width:3000px">wide</div>',
			transition: '<p style="transition:all .2s">words</p>',
			"gradient-text":
				'<p style="background:linear-gradient(red,blue);background-clip:text">words</p>',
			glass: '<p style="backdrop-filter:blur(4px)">words</p>',
			stripe: '<p style="border-radius:8px;border-left:4px solid red">words</p>',
			nested: `<div style="${box}"><div style="${box}"><h2>In</h2></div></div>`,
			emoji: "<p>\u{1F680} Launch</p>",
			unnamed: '<button style="width:44px;height:44px"><svg></svg></button>',
			target: '<button style="width:30px;height:30px">Go</button>',
			tiny: '<p style="font-size:10px">words</p>',
			contrast: '<p style="color:#aaa">words</p>',
			"cut-off":
				'<div style="width:80px;overflow:hidden"><p style="width:200px;margin:0">words that run on</p></div>',
			"main-action":
				'<button class="MuiButton-contained MuiButton-colorPrimary" style="width:90px;height:44px">A</button>'.repeat(
					2,
				),
		};
		for (const [check, html] of Object.entries(faults)) {
			expect(await audit(`<h1>Title</h1>${html}`), check).toContain(check);
		}
		expect(await audit("<p>No title</p>")).toEqual(["title"]);
		expect(await audit("<h1>Title</h1><p>Sound.</p>")).toEqual([]);
	});

	for (const { size, viewport, isPhone } of SIZES) {
		for (const screen of SCREENS) {
			test(`${screen.name} at ${size}px`, async ({ browser }) => {
				const context = await browser.newContext({
					colorScheme: "light",
					// Motion on, as most people have it: reduced motion hides a `transition: all`.
					reducedMotion: "no-preference",
					deviceScaleFactor: SHOTS ? 2 : 1,
					hasTouch: isPhone,
					isMobile: isPhone,
					storageState: { new: brandNew, "signed-out": signedOut, member: withEntries }[
						screen.as ?? "member"
					],
					viewport,
				});
				await setupPwaDismissal(context);
				const page = await context.newPage();
				await page.goto(screen.path);
				await screen.ready(page);

				for (const colorScheme of ["light", "dark"] as const) {
					await page.emulateMedia({ colorScheme });
					await page.waitForFunction((isDark) => {
						const rgb = getComputedStyle(document.body).backgroundColor.match(/\d+/g) ?? [];
						return rgb.slice(0, 3).reduce((sum, v) => sum + Number(v), 0) < 384 === isDark;
					}, colorScheme === "dark");
					await settle(page);
					if (SHOTS) {
						mkdirSync(SHOTS, { recursive: true });
						await page.screenshot({
							fullPage: true,
							path: path.join(SHOTS, `${screen.name}@${size}-${colorScheme}.png`),
						});
					}
					// A sync can start between the wait and the reading and catch a button half
					// faded: a real fault is still there on the next look.
					let findings = await page.evaluate(auditScreen, { isPhone });
					for (let look = 0; look < 2 && findings.length > 0; look++) {
						await page.waitForTimeout(400);
						await settle(page);
						findings = await page.evaluate(auditScreen, { isPhone });
					}
					expect
						.soft(
							findings.map((f) => `[${f.check}] ${f.where}: ${f.detail}`),
							colorScheme,
						)
						.toEqual([]);
				}
				await context.close();
			});
		}
	}
});
