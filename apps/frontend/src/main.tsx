/*
 * Copyright (c) 2025 Hexatech Hub Solutions LLP, India
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */
// Before any schema is built: no `new Function` probe for the CSP to report.
import "@frontend/zod-jitless";
// Chromium fires `beforeinstallprompt` once, early, only to listeners that already exist.
import "@frontend/utils/install-prompt";
import App from "@frontend/App.tsx";
import { isTest } from "@frontend/configs/env.config";
import {
	listenForStaleChunks,
	requireUpdate,
	useNewVersion,
} from "@frontend/lib/app-update/app-update";
import { queryClient } from "@frontend/utils/queryClient";
import { followSignOutInOtherTabs } from "@frontend/utils/signout.utils";
import { onUpdateRequired } from "@frontend/utils/update_required.channel";
import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { initInstrumentation } from "./instrumentation";

// Before any route's code is fetched: a chunk a deploy removed takes the new
// version; a 426 from the server, here or in a worker, does too (root ADR-056).
listenForStaleChunks();
onUpdateRequired(requireUpdate);

// Test-only escape hatch: expose the worker proxies on `window` so
// Playwright specs can drive Dexie invariants (e.g. the
// `filesDb.bulkUpsertFromServer` merge policy) and the MediaWorker's
// thumbnails without a real CDN upload, and set the new-version state.
// Never bundled outside test builds — `isTest` is dead-code-eliminated at
// build time.
if (isTest) {
	void import("./worker/worker.proxy").then((m) => {
		(window as unknown as { __testHooks?: unknown }).__testHooks = {
			getDataProxy: m.getDataProxy,
			getMediaProxy: m.getMediaProxy,
			// Shows the update strip without a real deploy (e2e/app-update.spec.ts).
			newVersion: useNewVersion,
		};
	});
}

// Signing out in one tab signs out every tab of this browser.
followSignOutInOtherTabs();

// A page restored from the back/forward cache never re-runs its loaders, so
// Back after signing out could show the signed-in page as it was. Reload it
// and let the session decide (offline, the service worker serves the shell).
window.addEventListener("pageshow", (event) => {
	if (event.persisted) window.location.reload();
});

// Defensive mounting: ensure the root element exists and create the root
// only once. This pattern is compatible with React 18/19 root API and is
// resilient for incremental upgrades and hydration strategies.
const container = document.getElementById("root");
if (!container) {
	throw new Error('Root element with id "root" not found');
}

const root = createRoot(container, {
	// Simple error logging until Sentry loads
	onUncaughtError: (error, errorInfo) => {
		console.error("Uncaught error:", error, errorInfo.componentStack);
	},
});

root.render(
	<StrictMode>
		<QueryClientProvider client={queryClient}>
			<App />
		</QueryClientProvider>
	</StrictMode>,
);

const startDeferredTasks = () => {
	// Wait one frame to ensure root.render() has settled visually
	requestAnimationFrame(() => {
		document.body.classList.add("app-mounted");
	});

	// Initialize PWA and background tasks after the critical path
	import("./pwa-init").then((m) => m.initPWA());

	// Initialize Sentry/Instrumentation lazily
	initInstrumentation();
};

if ("requestIdleCallback" in window) {
	window.requestIdleCallback(() => startDeferredTasks());
} else {
	setTimeout(startDeferredTasks, 2000); // Fallback for browsers without idle support
}
