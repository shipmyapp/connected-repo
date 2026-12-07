import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Standalone vitest config (does NOT load vite.config.ts, which pulls in the
// PWA plugin + build-time env validation that unit tests don't need). Pure
// logic (sync/merge helpers, utils) runs in node — no DOM, no Dexie, no
// workers. Component tests opt into jsdom with the
// `// @vitest-environment jsdom` pragma and render through
// `src/test/render.tsx`.
export default defineConfig({
	resolve: {
		alias: {
			"@frontend": path.resolve(__dirname, "./src"),
		},
	},
	oxc: { jsx: { runtime: "automatic" } },
	// vite.config.ts stamps the build's time; tests get a fixed one.
	define: { __APP_BUILT_AT__: JSON.stringify("2026-12-01T00:00:00.000Z") },
	test: {
		environment: "node",
		setupFiles: ["./src/test/setup.ts"],
		// Node 25+ defines its own global localStorage/sessionStorage (empty
		// without --localstorage-file), which hides jsdom's: turn Node's off so
		// jsdom tests get the browser's storage.
		execArgv: ["--no-experimental-webstorage"],
		include: ["src/**/*.test.{ts,tsx}"],
		// e2e specs are Playwright, not vitest.
		exclude: ["e2e/**", "node_modules/**", "**/*.spec.ts"],
	},
});
