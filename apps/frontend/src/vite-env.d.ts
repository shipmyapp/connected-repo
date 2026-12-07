/// <reference types="vite" />
/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/react" />
/// <reference types="vite-plugin-pwa/info" />
/// <reference lib="webworker" />
/// <reference types="vite-plugin-pwa/client" />
/// <reference types="dom-chromium-installation-events" />

interface Window {
	chrome?: unknown;
}

/** When this build was made (ISO time), from `define` in vite.config.ts. */
declare const __APP_BUILT_AT__: string;
