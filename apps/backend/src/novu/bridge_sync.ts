/**
 * Tells Novu to read the workflows from our bridge: the one request the
 * `npx novu sync` CLI makes (`POST /v1/bridge/sync?source=cli` with the bridge
 * URL, authorised by the secret key). Novu then calls the bridge back
 * (`/api/novu?action=discover`, signed with the same key) and stores what it
 * finds. Done with `fetch` rather than the CLI: `npx -y novu@latest` downloaded
 * the whole CLI into every new container on every start, and on MyPropInfo's
 * server those copies filled the disk. From MyPropInfo, by way of Kosh 27a82b3.
 */
export const syncNovuBridge = async (input: {
	apiUrl: string;
	bridgeUrl: string;
	secretKey: string;
	timeoutMs?: number;
}): Promise<{ status: number; body: string }> => {
	const response = await fetch(`${input.apiUrl.replace(/\/$/, "")}/v1/bridge/sync?source=cli`, {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			Authorization: `ApiKey ${input.secretKey}`,
		},
		body: JSON.stringify({ bridgeUrl: input.bridgeUrl }),
		// Novu calls the bridge back before answering, which can take a while.
		signal: AbortSignal.timeout(input.timeoutMs ?? 120_000),
	});
	const body = await response.text();
	if (!response.ok) {
		throw new Error(`Novu sync answered ${response.status}: ${body.slice(0, 500)}`);
	}
	return { status: response.status, body: body.slice(0, 500) };
};

/** Novu Cloud (US) when `NOVU_API_URL` is blank, as the API client does. */
export const NOVU_CLOUD_API_URL = "https://api.novu.co";

/** Where Novu reaches the bridge: `NOVU_BRIDGE_URL`, else `/api/novu` on the API's public URL. */
export const bridgeUrlFor = (input: { bridgeUrl?: string; apiPublicUrl: string }): string =>
	input.bridgeUrl ?? `${new URL(input.apiPublicUrl).origin}/api/novu`;
