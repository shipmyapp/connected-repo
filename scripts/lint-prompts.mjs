#!/usr/bin/env node
/**
 * docs/prompts.md is copied by people who do not know the repo yet, so every
 * skill (`/name`) and every `yarn` command in it has to exist.
 *
 * Run: `yarn lint:prompts`.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const text = readFileSync(join(root, "docs/prompts.md"), "utf8");
const { scripts } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const named = (pattern) => [...new Set([...text.matchAll(pattern)].map((m) => m[1]))];

const skills = named(/(?<=[\s(])\/([a-z]+(?:-[a-z]+)*)\b/g);
const missing = [
	...skills
		.filter((s) => !existsSync(join(root, ".claude/skills", s, "SKILL.md")))
		.map((s) => `/${s}`),
	...named(/\byarn ([a-z]+(?::[a-z]+)*)/g)
		.filter((s) => !(s in scripts))
		.map((s) => `yarn ${s}`),
];

if (skills.length === 0) missing.push("any skill at all: has the format changed?");
if (missing.length > 0) {
	console.error(`docs/prompts.md names what does not exist: ${missing.join(", ")}`);
	process.exit(1);
}
console.log(`Prompts: ${skills.length} skill(s) named, all here.`);
