import { getContrastRatio } from "@mui/material/styles";
import { describe, expect, it } from "vitest";
import { createAppTheme } from "./theme.config";

// jsdom applies no media queries to computed style, so the rules are read
// from the theme itself.
describe("the shared accessibility floor", () => {
	it.each(["light", "dark"] as const)("is in the %s theme", (mode) => {
		const theme = createAppTheme(mode);
		const overrides = theme.components?.MuiCssBaseline?.styleOverrides;
		expect(typeof overrides).toBe("function");
		if (typeof overrides !== "function") return;
		const rules = overrides(theme) as Record<string, unknown>;
		expect(rules[":focus-visible"]).toMatchObject({
			outline: `2px solid ${theme.palette.primary.main}`,
		});
		expect(rules["@media (prefers-reduced-motion: reduce)"]).toBeDefined();
		expect(rules["@media (pointer: coarse)"]).toMatchObject({
			"input, textarea, select": { fontSize: "16px !important" },
			".MuiIconButton-root": { minWidth: 44 },
		});
	});
});

describe("dialogs docked as drawers", () => {
	it("rise by the keyboard inset an AppDialog sets on its paper", () => {
		const theme = createAppTheme("light");
		const paper = theme.components?.MuiDialog?.styleOverrides?.paper;
		expect(typeof paper).toBe("function");
		if (typeof paper !== "function") return;
		const rules = paper({ theme, ownerState: { open: true } }) as Record<string, unknown>;
		expect(rules.marginBottom).toBe("var(--keyboard-inset, 0px)");
		expect(rules.maxHeight).toBe("calc(92dvh - var(--keyboard-inset, 0px))");
	});
});

// WCAG AA for normal text: 4.5:1. A colour that fails here fails for every
// team that keeps the stock palette (docs/design/direction.md, section 2).
describe("the contrast floor", () => {
	it.each(["light", "dark"] as const)("holds in the %s theme", (mode) => {
		const { palette } = createAppTheme(mode);
		const pairs: Array<[string, string, string]> = [];
		for (const role of ["primary", "secondary", "success", "error", "info"] as const) {
			pairs.push([`${role} button text`, palette[role].contrastText, palette[role].main]);
		}
		for (const surface of [palette.background.default, palette.background.paper]) {
			pairs.push(["body text", palette.text.primary, surface]);
			pairs.push(["secondary text", palette.text.secondary, surface]);
			pairs.push(["primary as text", palette.primary.main, surface]);
			pairs.push(["error as text", palette.error.main, surface]);
		}
		const failing = pairs
			.map(([what, fg, bg]) => ({ what, fg, bg, ratio: getContrastRatio(fg, bg) }))
			.filter(({ ratio }) => ratio < 4.5);
		expect(failing).toEqual([]);
	});

	it.each(["#ffeb3b", "#00bcd4", "#ff9800", "#3f51b5", "#808080"])(
		"holds for a team whose primary is %s",
		(primary) => {
			const { palette } = createAppTheme("light", { primary });
			expect(
				getContrastRatio(palette.primary.contrastText, palette.primary.main),
			).toBeGreaterThanOrEqual(4.5);
		},
	);
});
