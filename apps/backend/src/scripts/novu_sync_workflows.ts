import { bridgeUrlFor, NOVU_CLOUD_API_URL, syncNovuBridge } from "@backend/novu/bridge_sync";

/**
 * `yarn workspace @connected-repo/backend novu:sync`: the `npx novu sync`
 * equivalent (root ADR-059), by hand or from CI. Asks the Novu environment of
 * NOVU_SECRET_KEY to read the workflows from a running backend's bridge, then
 * Novu calls that bridge back, so it must be reachable from Novu. Syncs
 * whatever the bridge serves, changed or not: an edit made in the dashboard
 * since the last sync is replaced (run `novu:pull` first; skill `novu-pull`).
 * A start of the backend does the same on its own when the code changed.
 *
 * Reads only the shell's environment (never .env files, whose local key would
 * win over the one you mean):
 *
 *   NOVU_SECRET_KEY=<the environment's secret key> \
 *   NOVU_API_URL=https://api.novu.co \
 *   yarn novu:sync --bridge-url https://app.example.com/api/novu
 *
 * Without `--bridge-url`: NOVU_BRIDGE_URL, else <VITE_API_URL>/api/novu.
 */
const argument = (name: string): string | undefined => {
	const at = process.argv.indexOf(name);
	return at === -1 ? undefined : process.argv[at + 1];
};

const main = async () => {
	const secretKey = process.env.NOVU_SECRET_KEY;
	const apiPublicUrl = process.env.VITE_API_URL;
	const bridgeUrl = argument("--bridge-url") ?? process.env.NOVU_BRIDGE_URL;
	if (!secretKey || (!bridgeUrl && !apiPublicUrl)) {
		console.error(
			"Run as: NOVU_SECRET_KEY=<key> NOVU_API_URL=<api> yarn novu:sync --bridge-url <https://…/api/novu>",
		);
		process.exit(1);
	}
	const apiUrl = process.env.NOVU_API_URL || NOVU_CLOUD_API_URL;
	const target = bridgeUrlFor({ bridgeUrl, apiPublicUrl: apiPublicUrl ?? "" });
	console.info(`Syncing workflows from ${target} to ${apiUrl}`);
	const result = await syncNovuBridge({ apiUrl, bridgeUrl: target, secretKey });
	console.info(`Novu sync done (${result.status}).`);
};

main().catch((err: unknown) => {
	console.error(err instanceof Error ? err.message : err);
	process.exit(1);
});
