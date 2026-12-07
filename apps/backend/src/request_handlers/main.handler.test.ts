import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { recordAuthEmail } from "@backend/modules/auth/services/auth_email_outbox.auth.service";
import { mainRequestDispatcher } from "@backend/request_handlers/main.handler";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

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

describe("GET /robots.txt on the API host", () => {
	it("disallows everything and keeps the API's security headers", async () => {
		const res = await fetch(`${base}/robots.txt`);
		expect(res.status).toBe(200);
		expect(res.headers.get("content-type")).toMatch(/^text\/plain/);
		expect(await res.text()).toBe("User-agent: *\nDisallow: /\n");
		expect(res.headers.get("x-content-type-options")).toBe("nosniff");
	});

	it("answers only GET", async () => {
		const res = await fetch(`${base}/robots.txt`, { method: "POST" });
		expect(res.status).not.toBe(200);
	});
});

describe("GET /api/test/auth-emails (NODE_ENV=test only)", () => {
	it("answers the newest sign-in link sent to an address, or 404", async () => {
		const to = `outbox-${Date.now()}@example.com`;
		expect((await fetch(`${base}/api/test/auth-emails?to=${to}`)).status).toBe(404);
		recordAuthEmail(to, { kind: "verify", url: "http://localhost:3001/api/auth/verify-email?t=a" });
		recordAuthEmail(to, { kind: "reset", url: "http://localhost:3001/api/auth/reset-password/b" });
		const res = await fetch(`${base}/api/test/auth-emails?to=${to.toUpperCase()}&kind=verify`);
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({
			kind: "verify",
			url: "http://localhost:3001/api/auth/verify-email?t=a",
		});
	});
});
