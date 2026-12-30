#!/usr/bin/env node
/**
 * Design guard (docs/design/direction.md §10, from Kosh). Colours and fonts come from the theme
 * (`packages/ui-mui/src/theme/theme.config.tsx`), so a team host's branding and dark mode reach
 * every screen. This fails on:
 *
 *  1. a colour literal (`#hex`, `rgb()`, `rgba()`, `hsl()`, `hsla()`) in a string outside the
 *     theme file;
 *  2. a `fontFamily` naming a font outside the theme file (generic families such as `monospace`
 *     and `inherit` are fine);
 *  3. a palette path in a `color` prop (`color="text.secondary"`). MUI 9 dropped system props:
 *     the component's own `color` takes a palette name (`primary`, `error`, `textSecondary`,
 *     `textDisabled`) and passes anything else to the DOM, where it paints nothing. TypeScript
 *     accepts the string, so only this catches it. A path belongs in `sx={{ color: "…" }}`.
 *
 *  4. `transition: "all …"`: it animates layout too. Name the properties with
 *     `theme.transitions.create([...])` (§7);
 *  5. a `fontSize` under 12px (§3).
 *
 * The rendered half (overflow, contrast, tap targets, boxes in boxes) is `yarn check:design`.
 *
 * A literal that cannot come from the theme (a canvas drawn in a worker, a third party's logo,
 * the fallback shown when the theme itself failed) carries a `design-literal: <why>` comment on
 * its line or in the three lines above it. Tests are not scanned.
 *
 * Run: `yarn lint:design` (every file) or `node scripts/lint-design.mjs <files…>`.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const posix = (p) => p.split(sep).join("/");

const SCAN = ["apps/frontend/src", "apps/superadmin/src", "packages/ui-mui/src"];
const EXT = /\.(ts|tsx)$/;
const SKIP = /\.(test|spec)\.tsx?$|\.d\.ts$/;

/** Where colour and font literals live. */
const THEME_FILES = new Set(["packages/ui-mui/src/theme/theme.config.tsx"]);

const COLOUR = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?)\(\s*\d/;
const GENERIC_FONT = /^(inherit|initial|unset|monospace|serif|sans-serif|system-ui|ui-monospace)$/;
const FONT = /fontFamily\s*:\s*["'`]([^"'`]*)["'`]/;
const COLOUR_PROP = /\bcolor=(?:"[a-z]+\.[a-zA-Z]+"|\{[^}]*["'][a-z]+\.[a-zA-Z]+["'][^}]*\})/;
const TRANSITION_ALL = /\btransition\s*:\s*["'`]all\b/;
const FONT_SIZE = /\bfontSize\s*:\s*(?:["'`]([\d.]+)(rem|px)["'`]|([\d.]+)\b)/;
const REASON = /design-literal:\s*\S.{5,}/;
const LOOK_BACK = 3;

const walk = (dir) =>
	readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		if (statSync(path).isDirectory()) return name === "node_modules" ? [] : walk(path);
		return EXT.test(name) ? [path] : [];
	});

const given = process.argv.slice(2);
const files = (given.length > 0 ? given.map((f) => join(root, f)) : SCAN.flatMap((d) => walk(join(root, d))))
	.filter((f) => existsSync(f))
	.map((f) => ({ path: f, rel: posix(relative(root, f)) }))
	.filter(
		({ rel }) =>
			SCAN.some((d) => rel.startsWith(`${d}/`)) &&
			EXT.test(rel) &&
			!SKIP.test(rel) &&
			!THEME_FILES.has(rel),
	);

const fontProblem = (code) => {
	const match = FONT.exec(code);
	if (!match) return false;
	const families = match[1].split(",").map((f) => f.trim().replace(/^["']|["']$/g, ""));
	return families.some((f) => f !== "" && !GENERIC_FONT.test(f));
};

const isTinyFont = (code) => {
	const match = FONT_SIZE.exec(code);
	if (!match) return false;
	const size = Number(match[1] ?? match[3]);
	return (match[2] === "rem" ? size * 16 : size) < 12;
};

const problems = [];
for (const { path, rel } of files) {
	const lines = readFileSync(path, "utf8").split("\n");
	let inBlockComment = false;
	lines.forEach((line, i) => {
		const trimmed = line.trim();
		if (inBlockComment) {
			if (trimmed.includes("*/")) inBlockComment = false;
			return;
		}
		if (trimmed.startsWith("/*") || trimmed.startsWith("*")) {
			if (trimmed.startsWith("/*") && !trimmed.includes("*/")) inBlockComment = true;
			return;
		}
		const code = line.replace(/\/\/.*$/, "");
		if (COLOUR_PROP.test(code)) {
			problems.push(`${rel}:${i + 1}  palette path in a color prop: use textSecondary / error / … or sx  ${trimmed.slice(0, 80)}`);
			return;
		}
		if (TRANSITION_ALL.test(code)) {
			problems.push(`${rel}:${i + 1}  transition: all: name the properties with theme.transitions.create  ${trimmed.slice(0, 80)}`);
			return;
		}
		if (isTinyFont(code)) {
			problems.push(`${rel}:${i + 1}  words under 12px  ${trimmed.slice(0, 80)}`);
			return;
		}
		// "#123" in a URL fragment or a selector is not a colour: only a literal inside a string.
		const colour = COLOUR.test(code) && /["'`]/.test(code);
		const font = fontProblem(code);
		if (!colour && !font) return;
		const near = lines.slice(Math.max(0, i - LOOK_BACK), i + 1);
		if (near.some((l) => REASON.test(l))) return;
		const what = colour ? "colour literal: use a theme token" : "font family: use the theme's";
		problems.push(`${rel}:${i + 1}  ${what}  ${trimmed.slice(0, 80)}`);
	});
}

if (problems.length > 0) {
	console.error(`Design guard: ${problems.length} problem(s)\n`);
	for (const p of problems) console.error(`  ${p}`);
	console.error(
		"\nRead colours from the theme (`sx={{ color: \"primary.main\" }}`, `boxShadow: 2`, or" +
			"\n`(theme) => alpha(theme.palette.primary.main, 0.2)`); see docs/design/direction.md." +
			"\nIf the theme truly cannot reach it, put `// design-literal: <why>` on the line or just above it.",
	);
	process.exit(1);
}
console.log(`Design guard: ${files.length} file(s) clean.`);
