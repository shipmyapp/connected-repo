import { env } from "@backend/configs/env.config";
import { db } from "@backend/db/db";
import { tbus } from "@backend/events/tbus";
import { auth } from "@backend/modules/auth/auth.config";
import { userAppRouter } from "@backend/routers/user_app/user_app.router";
import { createUserAndLogin } from "@backend/test/utils/user-auth.utils";
import { redisReady } from "@backend/utils/redis.utils";
import { transformSessionAndUserData } from "@backend/utils/session.utils";
import { createRouterClient } from "@orpc/server";
import { betterAuth } from "better-auth";
import { ulid } from "ulid";
import { beforeEach, describe, expect, it, type TestContext, vi } from "vitest";
import { lastAuthEmail } from "./services/auth_email_outbox.auth.service";
import { isSessionRevoked } from "./services/revoked_sessions.auth.service";

// Email and password beside Google and Apple (ADR-020, owner 2026-12-07; from Kosh 0532177).

const PASSWORD = "password123";
const address = (label: string) => `${label}-${ulid().toLowerCase()}@example.com`;

const signInWorks = async (email: string, password: string) =>
	auth.api
		.signInEmail({ body: { email, password } })
		.then(() => true)
		.catch(() => false);

const signUp = async (email: string, headers?: Headers) =>
	auth.api.signUpEmail({
		body: { email, password: PASSWORD, name: "Pat Doe", journalReminderTimes: [] },
		headers,
	});

const needsRedis = async (ctx: TestContext) => {
	if (await redisReady(1500)) return;
	if (process.env.CI) throw new Error("CI must run a Redis service at REDIS_URL");
	ctx.skip();
};

/** The reset token out of the link Better Auth emailed: `/reset-password/<token>?callbackURL=…`. */
const resetTokenOf = (url: string) => new URL(url).pathname.split("/").at(-1) ?? "";

describe("signing up and in with a password", () => {
	it("signs up and in; a wrong password is refused", async () => {
		const email = address("pw");
		const { user, token } = await signUp(email);
		// Test mode: no confirmation step, so the sign-up signs in at once.
		expect(token).toBeTruthy();
		expect(await db.accounts.where({ userId: user.id }).pluck("providerId")).toEqual([
			"credential",
		]);
		expect(await signInWorks(email, PASSWORD)).toBe(true);
		expect(await signInWorks(email, "not-the-password")).toBe(false);
	});

	it("stores only a salted hash of the password", async () => {
		const email = address("hash");
		const { user } = await signUp(email);
		const stored = await db.accounts
			.where({ userId: user.id, providerId: "credential" })
			.get("password");
		expect(stored).toBeTruthy();
		expect(stored).not.toContain(PASSWORD);
		// Better Auth's scrypt format: `<salt hex>:<key hex>`.
		expect(stored).toMatch(/^[0-9a-f]{32}:[0-9a-f]{128}$/);
	});

	it("refuses a password shorter than 8 characters", async () => {
		await expect(
			auth.api.signUpEmail({
				body: { email: address("short"), password: "short", name: "Pat", journalReminderTimes: [] },
			}),
		).rejects.toMatchObject({ body: { code: "PASSWORD_TOO_SHORT" } });
	});
});

describe("email confirmation outside test", () => {
	it("is required in production and staging, and not under test", async () => {
		expect(auth.options.emailAndPassword?.requireEmailVerification).toBe(false);
		vi.resetModules();
		vi.doMock("@backend/configs/env.config", async (importOriginal) => ({
			...(await importOriginal<typeof import("@backend/configs/env.config")>()),
			isProd: true,
		}));
		const prod = await import("./auth.config.js");
		const prodOutbox = await import("./services/auth_email_outbox.auth.service.js");
		vi.doUnmock("@backend/configs/env.config");
		vi.resetModules();

		const { emailAndPassword, emailVerification } = prod.auth.options;
		expect(emailAndPassword).toMatchObject({
			enabled: true,
			requireEmailVerification: true,
			autoSignIn: false,
			revokeSessionsOnPasswordReset: true,
			resetPasswordTokenExpiresIn: 3600,
		});
		expect(emailVerification).toMatchObject({ sendOnSignUp: true, expiresIn: 3600 });

		// The production rules on this file's database: a sign-up gets no
		// session, a sign-in waits for the link, and the link signs in.
		const prodAuth = betterAuth({ ...auth.options, emailAndPassword, emailVerification });
		const email = address("confirm");
		const signedUp = await prodAuth.api.signUpEmail({
			body: { email, password: PASSWORD, name: "Pat", journalReminderTimes: [] },
		});
		expect(signedUp.token).toBeNull();
		await expect(
			prodAuth.api.signInEmail({ body: { email, password: PASSWORD } }),
		).rejects.toMatchObject({ statusCode: 403, body: { code: "EMAIL_NOT_VERIFIED" } });

		const link = prodOutbox.lastAuthEmail(email, "verify");
		expect(link?.url).toContain("/api/auth/verify-email?token=");
		const token = new URL(link?.url ?? "http://x").searchParams.get("token") ?? "";
		await prodAuth.api.verifyEmail({ query: { token } });
		expect(await db.users.where({ email }).get("emailVerified")).toBe(true);
		await expect(
			prodAuth.api.signInEmail({ body: { email, password: PASSWORD } }),
		).resolves.toMatchObject({ token: expect.any(String) });
	});
});

describe("the sign-in emails", () => {
	beforeEach(() => {
		vi.mocked(tbus.send).mockClear();
	});

	it("go to Novu's auth-email workflow with the kind and the link", async () => {
		const ctx = await createUserAndLogin({ email: address("mail") });
		await auth.api.requestPasswordReset({
			body: {
				email: ctx.user.email ?? "",
				redirectTo: "http://localhost:5174/auth/reset-password",
			},
		});
		const sent = JSON.stringify(vi.mocked(tbus.send).mock.calls);
		expect(sent).toContain('"workflowId":"auth-email"');
		expect(sent).toContain('"kind":"reset"');
		expect(sent).toContain(`"subscriberId":"${ctx.user.id}"`);
		const link = lastAuthEmail(ctx.user.email ?? "", "reset");
		expect(sent).toContain(JSON.stringify(link?.url));
	});

	it("answer an unknown address the same, and send nothing", async () => {
		const email = address("nobody");
		await expect(auth.api.requestPasswordReset({ body: { email } })).resolves.toMatchObject({
			status: true,
		});
		expect(lastAuthEmail(email)).toBeNull();
		expect(vi.mocked(tbus.send)).not.toHaveBeenCalled();
	});
});

describe("password reset", () => {
	it("sets a new password from a one-hour link and ends every session", async () => {
		const ctx = await createUserAndLogin({ email: address("reset") });
		const email = ctx.user.email ?? "";
		const second = await auth.api.signInEmail({ body: { email, password: PASSWORD } });
		const before = await db.sessions.unscope("default").where({ userId: ctx.user.id }).pluck("id");
		expect(before.length).toBeGreaterThanOrEqual(2);
		expect(second.token).toBeTruthy();

		// Connect first: ending a session records it in Redis, which fails fast while not connected.
		const withRedis = await redisReady(1500);
		const asked = Date.now();
		await auth.api.requestPasswordReset({
			body: { email, redirectTo: "http://localhost:5174/auth/reset-password" },
		});
		const token = resetTokenOf(lastAuthEmail(email, "reset")?.url ?? "");
		const expiresAt = await db.verifications
			.where({ identifier: `reset-password:${token}` })
			.get("expiresAt");
		expect(Number(expiresAt) - asked).toBeGreaterThan(59 * 60_000);
		expect(Number(expiresAt) - asked).toBeLessThanOrEqual(61 * 60_000);

		await auth.api.resetPassword({ body: { token, newPassword: "a-new-password" } });

		// Ended: the adapter marks them invalid (the default scope hides them).
		expect(await db.sessions.where({ userId: ctx.user.id }).count()).toBe(0);
		if (withRedis) {
			for (const id of before) expect(await isSessionRevoked(id)).toBe(true);
		}
		expect(await signInWorks(email, PASSWORD)).toBe(false);
		expect(await signInWorks(email, "a-new-password")).toBe(true);
		// The link works once.
		await expect(
			auth.api.resetPassword({ body: { token, newPassword: "another-password" } }),
		).rejects.toMatchObject({ body: { code: "INVALID_TOKEN" } });
	});

	it("gives a Google-only account a password", async () => {
		const ctx = await createUserAndLogin({ email: address("google-only") });
		await db.accounts.where({ userId: ctx.user.id }).update({ providerId: "google" });
		const email = ctx.user.email ?? "";
		await auth.api.requestPasswordReset({ body: { email } });
		const token = resetTokenOf(lastAuthEmail(email, "reset")?.url ?? "");
		await auth.api.resetPassword({ body: { token, newPassword: "a-new-password" } });
		expect((await db.accounts.where({ userId: ctx.user.id }).pluck("providerId")).sort()).toEqual([
			"credential",
			"google",
		]);
	});
});

describe("limits per address and per client address", () => {
	// Only requests from outside are charged (`ctx.request` set), so these go over HTTP.
	const hex = () => Math.floor(Math.random() * 0xffff).toString(16);
	const randomIp = () => `2001:db8::${hex()}:${hex()}:${hex()}`;
	const post = async (path: string, body: Record<string, unknown>, ip: string) => {
		const response = await auth.handler(
			new Request(`${env.VITE_API_URL}/api/auth${path}`, {
				method: "POST",
				headers: {
					"content-type": "application/json",
					origin: env.WEBAPP_URL,
					"x-client-ip": ip,
				},
				body: JSON.stringify(body),
			}),
		);
		const json: unknown = await response.json().catch(() => null);
		const code = json && typeof json === "object" && "code" in json ? String(json.code) : undefined;
		return { status: response.status, code, retryAfter: response.headers.get("retry-after") };
	};
	const signUpBody = (email: string) => ({
		email,
		password: PASSWORD,
		name: "Pat Doe",
		timezone: "Etc/UTC",
		journalReminderTimes: [],
	});

	it("a reset link: 3 an hour per address", async (ctx) => {
		await needsRedis(ctx);
		const email = address("limit-reset");
		for (let i = 0; i < 3; i++) {
			expect((await post("/request-password-reset", { email }, randomIp())).status).toBe(200);
		}
		const refused = await post("/request-password-reset", { email }, randomIp());
		expect(refused).toMatchObject({ status: 429, code: "TOO_MANY_ATTEMPTS" });
		expect(Number(refused.retryAfter)).toBeGreaterThan(0);
	});

	it("sign-in: 10 per 15 minutes per address, the right password included", async (ctx) => {
		await needsRedis(ctx);
		const email = address("limit-sign-in");
		await signUp(email);
		for (let i = 0; i < 10; i++) {
			const wrong = await post("/sign-in/email", { email, password: "wrong-password" }, randomIp());
			expect(wrong.status).toBe(401);
		}
		expect(await post("/sign-in/email", { email, password: PASSWORD }, randomIp())).toMatchObject({
			status: 429,
			code: "TOO_MANY_ATTEMPTS",
		});
		// In-process calls (the server's own) are not charged.
		expect(await signInWorks(email, PASSWORD)).toBe(true);
	});

	it("sign-up: 10 an hour per client address", async (ctx) => {
		await needsRedis(ctx);
		const ip = randomIp();
		for (let i = 0; i < 10; i++) {
			expect((await post("/sign-up/email", signUpBody(address(`ip-${i}`)), ip)).status).toBe(200);
		}
		expect(await post("/sign-up/email", signUpBody(address("ip-11")), ip)).toMatchObject({
			status: 429,
			code: "TOO_MANY_ATTEMPTS",
		});
		// Another network is not held back.
		expect((await post("/sign-up/email", signUpBody(address("ip-other")), randomIp())).status).toBe(
			200,
		);
	});

	it("a new confirmation link: 3 an hour per address", async (ctx) => {
		await needsRedis(ctx);
		const email = address("limit-verify");
		await signUp(email);
		for (let i = 0; i < 3; i++) {
			expect((await post("/send-verification-email", { email }, randomIp())).status).toBe(200);
		}
		expect(await post("/send-verification-email", { email }, randomIp())).toMatchObject({
			status: 429,
			code: "TOO_MANY_ATTEMPTS",
		});
	});
});

describe("a password confirms a sensitive act", () => {
	it("REAUTH_REQUIRED names the password, and signing in with it again passes", async () => {
		const ctx = await createUserAndLogin({ email: address("reauth") });
		await db.sessions.find(ctx.session.id).update({ createdAt: Date.now() - 11 * 60_000 });
		const app = (headers: Headers) =>
			createRouterClient(userAppRouter, {
				context: { ...ctx, reqHeaders: headers },
			});
		const stale = new Headers(ctx.reqHeaders);
		stale.set(
			"cookie",
			(stale.get("cookie") ?? "")
				.split(";")
				.filter((p) => !p.trim().split("=")[0]?.endsWith(".session_data"))
				.join(";"),
		);
		await expect(app(stale).account.exportData()).rejects.toMatchObject({
			code: "REAUTH_REQUIRED",
			data: { providers: ["credential"] },
		});

		// What the app's "Confirm it's you" dialog does: sign in with the password.
		const response = await auth.api.signInEmail({
			body: { email: ctx.user.email ?? "", password: PASSWORD },
			asResponse: true,
		});
		const headers = new Headers({ cookie: response.headers.getSetCookie().join("; ") });
		const data = await auth.api.getSession({ headers });
		if (!data) throw new Error("no session");
		const again = { ...transformSessionAndUserData(data), reqHeaders: headers };
		const client = createRouterClient(userAppRouter, { context: again });
		await expect(client.account.exportData()).resolves.toMatchObject({
			account: expect.objectContaining({ id: ctx.user.id }),
		});
	});
});
