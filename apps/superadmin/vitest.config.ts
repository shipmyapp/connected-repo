import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Standalone vitest config, like the frontend's: vite.config.ts carries the dev
// proxy and build settings, which tests do not need. Component tests run in
// jsdom.
export default defineConfig({
	resolve: {
		alias: {
			"@superadmin": path.resolve(__dirname, "./src"),
		},
	},
	oxc: { jsx: { runtime: "automatic" } },
	test: {
		environment: "jsdom",
		// Node 25+ defines its own empty global localStorage, which hides jsdom's.
		execArgv: ["--no-experimental-webstorage"],
		include: ["src/**/*.test.{ts,tsx}"],
	},
});
