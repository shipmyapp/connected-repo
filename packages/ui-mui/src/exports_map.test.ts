import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "..");
const exportsMap = (
	JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
		exports: Record<string, { types?: string }>;
	}
).exports;

describe("package.json exports", () => {
	// A file whose extension differs from its folder's `types` pattern resolves
	// only through dist/, so a typecheck on a fresh clone fails (ADR-U10).
	it("names every source file by the extension its folder's types pattern expects", () => {
		const mismatched: string[] = [];
		for (const { types } of Object.values(exportsMap)) {
			if (!types?.includes("*")) continue;
			const folder = types.slice(0, types.lastIndexOf("/"));
			const extension = types.slice(types.lastIndexOf("*") + 1);
			for (const file of readdirSync(join(root, folder))) {
				if (!/\.tsx?$/.test(file) || file.includes(".test.")) continue;
				if (!file.endsWith(extension)) mismatched.push(`${folder}/${file}`);
			}
		}
		expect(mismatched).toEqual([]);
	});
});
