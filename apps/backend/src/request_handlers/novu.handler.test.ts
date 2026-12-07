import { createHmac } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { novuWorkflows } from "@backend/novu/workflows";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createNovuBridgeHandler, NOVU_BRIDGE_PATH, novuHandler } from "./novu.handler";

const SECRET = "test-bridge-secret";

const sign = (body: unknown, secret = SECRET, t = Date.now()) => {
	const v1 = createHmac("sha256", secret)
		.update(`${t}.${JSON.stringify(body)}`)
		.digest("hex");
	return `t=${t},v1=${v1}`;
};

describe("Novu bridge handler", () => {
	let server: Server;
	let base: string;

	beforeAll(async () => {
		const bridge = createNovuBridgeHandler({ secretKey: SECRET, strictAuthentication: true });
		server = createServer((req, res) => void novuHandler.handle(req, res, bridge));
		await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
		base = `http://127.0.0.1:${(server.address() as AddressInfo).port}${NOVU_BRIDGE_PATH}`;
	});

	afterAll(async () => {
		await new Promise<void>((resolve) => server.close(() => resolve()));
	});

	it("answers the health check without a signature", async () => {
		const res = await fetch(`${base}?action=health-check`);
		expect(res.status).toBe(200);
		const body = (await res.json()) as { status: string; discovered: { workflows: number } };
		expect(body.status).toBe("ok");
		expect(body.discovered.workflows).toBe(novuWorkflows.length);
	});

	it("refuses discover without a signature", async () => {
		const res = await fetch(`${base}?action=discover`);
		expect(res.status).toBe(401);
	});

	it("refuses discover signed with another key", async () => {
		const res = await fetch(`${base}?action=discover`, {
			headers: { "novu-signature": sign({}, "another-secret") },
		});
		expect(res.status).toBe(401);
	});

	it("refuses a signature older than five minutes", async () => {
		const res = await fetch(`${base}?action=discover`, {
			headers: { "novu-signature": sign({}, SECRET, Date.now() - 6 * 60_000) },
		});
		expect(res.status).toBe(401);
	});

	it("lists every workflow and its steps to a signed discover", async () => {
		const res = await fetch(`${base}?action=discover`, {
			headers: { "novu-signature": sign({}) },
		});
		expect(res.status).toBe(200);
		const body = (await res.json()) as {
			workflows: { workflowId: string; steps: { stepId: string; type: string }[] }[];
		};
		const byId = Object.fromEntries(
			body.workflows.map((w) => [w.workflowId, w.steps.map((s) => `${s.type}:${s.stepId}`)]),
		);
		expect(byId).toEqual({
			"journal-entry-created": expect.arrayContaining(["push:send-push", "in_app:send-in-app"]),
			"auth-email": ["email:send-email"],
			"team-invitation": ["email:send-email"],
			"test-push": ["push:send-push", "in_app:send-in-app"],
			"user-created": ["push:send-push", "in_app:send-in-app"],
			"user-reminder": expect.arrayContaining(["push:send-push", "in_app:send-in-app"]),
		});
	});

	it("answers 503 when no secret key is configured", async () => {
		const disabled = createServer((req, res) => void novuHandler.handle(req, res, null));
		await new Promise<void>((resolve) => disabled.listen(0, "127.0.0.1", resolve));
		const port = (disabled.address() as AddressInfo).port;
		try {
			const res = await fetch(`http://127.0.0.1:${port}${NOVU_BRIDGE_PATH}?action=discover`);
			expect(res.status).toBe(503);
		} finally {
			await new Promise<void>((resolve) => disabled.close(() => resolve()));
		}
	});
});
