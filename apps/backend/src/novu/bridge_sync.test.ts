import { afterEach, describe, expect, it, vi } from "vitest";
import { bridgeUrlFor, syncNovuBridge } from "./bridge_sync";

describe("syncNovuBridge", () => {
	afterEach(() => vi.unstubAllGlobals());

	it("makes the CLI's one request: the bridge URL, authorised by the secret key", async () => {
		const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 201 }));
		vi.stubGlobal("fetch", fetchMock);
		await syncNovuBridge({
			apiUrl: "https://novu.example/",
			bridgeUrl: "https://app.example/api/novu",
			secretKey: "k",
		});
		const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
		expect(url).toBe("https://novu.example/v1/bridge/sync?source=cli");
		expect(init.method).toBe("POST");
		expect(init.headers).toMatchObject({ Authorization: "ApiKey k" });
		expect(JSON.parse(String(init.body))).toEqual({ bridgeUrl: "https://app.example/api/novu" });
	});

	it("fails with Novu's answer when it refuses", async () => {
		vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("bad bridge", { status: 400 })));
		await expect(
			syncNovuBridge({
				apiUrl: "https://novu.example",
				bridgeUrl: "https://app.example/api/novu",
				secretKey: "k",
			}),
		).rejects.toThrow("Novu sync answered 400: bad bridge");
	});
});

describe("bridgeUrlFor", () => {
	it("is /api/novu on the API's origin unless NOVU_BRIDGE_URL says otherwise", () => {
		expect(bridgeUrlFor({ apiPublicUrl: "https://app.example/some/path" })).toBe(
			"https://app.example/api/novu",
		);
		expect(
			bridgeUrlFor({ bridgeUrl: "https://tunnel.example/api/novu", apiPublicUrl: "https://a.b" }),
		).toBe("https://tunnel.example/api/novu");
	});
});
