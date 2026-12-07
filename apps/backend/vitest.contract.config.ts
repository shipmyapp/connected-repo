/// <reference types="vitest" />
import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

/**
 * The contract tests read the routers' schemas and need no database: this
 * config runs them without the suite's setup file, so they can run anywhere
 * (`yarn test:contract`). The main config runs them too.
 */
export default defineConfig({
	test: {
		environment: "node",
		globals: true,
		include: ["src/**/*.contract.test.ts"],
	},
	resolve: {
		alias: {
			"@backend": resolve(__dirname, "src"),
		},
	},
});
