import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { mainRequestDispatcher } from "@backend/request_handlers/main.handler";
import {
	APP_BUILD_HEADER,
	UPDATE_REQUIRED,
} from "@connected-repo/zod-schemas/devices/app_build.rules";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const MINIMUM = "2026-11-20T00:00:00Z";

// A deployment that raised the minimum build (root ADR-056).
vi.mock("@backend/configs/compat.config", () => ({
	COMPAT_SHIMS: [],
	MINIMUM_APP_BUILD: "2026-11-20T00:00:00Z",
}));

let server: Server;
let base: string;

beforeAll(async () => {
	server = createServer((req, res) => {
		void mainRequestDispatcher(req, res);
	});
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
	server.closeAllConnections();
	await new Promise<void>((resolve) => server.close(() => resolve()));
});

const ask = (build: string | null) =>
	fetch(`${base}/api/user-app/health`, {
		method: "POST",
		headers: {
			"content-type": "application/json",
			...(build ? { [APP_BUILD_HEADER]: build } : {}),
		},
		body: JSON.stringify({}),
	});

describe("a web build older than the server serves", () => {
	it("is told to update (426 UPDATE_REQUIRED), and its browser keeps its data", async () => {
		const refused = await ask("2026-11-19T23:59:59Z");
		expect(refused.status).toBe(426);
		const body: { json?: { code?: string } } = await refused.json();
		expect(body.json?.code).toBe(UPDATE_REQUIRED);
		// "storage" would delete the device's unsynced offline writes.
		expect(refused.headers.get("clear-site-data")).toBeNull();
	});

	it("leaves the minimum build, a newer one and an unreadable one alone", async () => {
		expect((await ask(MINIMUM)).status).toBe(200);
		expect((await ask("2026-12-01T10:00:00+05:30")).status).toBe(200);
		expect((await ask("not a time")).status).toBe(200);
	});

	it("never refuses a request that names no build (mobile apps, scripts, older builds)", async () => {
		expect((await ask(null)).status).toBe(200);
	});

	it("lets a browser send the header across origins (CORS preflight)", async () => {
		const preflight = await fetch(`${base}/api/user-app/health`, {
			method: "OPTIONS",
			headers: {
				origin: "http://localhost:5174",
				"access-control-request-method": "POST",
				"access-control-request-headers": `content-type,${APP_BUILD_HEADER}`,
			},
		});
		expect(preflight.headers.get("access-control-allow-headers") ?? "").toContain(APP_BUILD_HEADER);
	});
});
