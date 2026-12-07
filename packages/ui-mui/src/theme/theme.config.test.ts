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
