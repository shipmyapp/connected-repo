type ClientMode = "auto" | "focus-existing" | "navigate-existing" | "navigate-new";

type AppManifestCommon = {
	display: "standalone";
	display_override: ("standalone" | "minimal-ui")[];
	categories: string[];
	lang: string;
	handle_links: "preferred";
	launch_handler: { client_mode: ClientMode[] };
};

/**
 * What every manifest of the app says alike: the shared app's static one
 * (apps/frontend/vite.config.ts) and a team's on its own host
 * (`buildTenantManifest`, /api/tenant/manifest.webmanifest). Without these, an
 * app installed from a team's host opened its links in a browser tab or a
 * second window. Name, id, icons and colours are each manifest's own.
 */
export const APP_MANIFEST_COMMON: AppManifestCommon = {
	display: "standalone",
	display_override: ["standalone", "minimal-ui"],
	categories: ["productivity", "lifestyle"],
	lang: "en",
	/** Chromium opens the app's links in the installed app. iOS has no such thing: Safari. */
	handle_links: "preferred",
	/** A link opens in the window already open, not a second one. */
	launch_handler: { client_mode: ["navigate-existing", "auto"] },
};

/**
 * Lets Chromium answer `getInstalledRelatedApps` for the app itself, so the
 * Install card leaves once it is installed: the manifest's own address.
 */
export const relatedApplicationsFor = (manifestUrl: string) => [
	{ platform: "webapp" as const, url: manifestUrl },
];
