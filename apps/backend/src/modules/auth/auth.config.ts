import { allowedOrigins } from "@backend/configs/allowed_origins.config";
import { env, isDev, isProd, isStaging, isTest } from "@backend/configs/env.config";
import { db } from "@backend/db/db";
import { deviceKeyOf } from "@backend/modules/devices/device_cookie.devices.middleware";
import { teamOriginsForAuthRequest } from "@backend/modules/teams/services/branding.teams.service";
import {
	ACCESS_TOKEN_SECONDS,
	hashOAuthToken,
	OAUTH_SCOPES,
	OAUTH_TOKEN_PREFIX,
	REFRESH_TOKEN_SECONDS,
	userMcpAudiences,
} from "@backend/modules/user_mcp/oauth.user_mcp.config";
import { cancelDeletionOnSignIn } from "@backend/modules/users/services/deletion.users.service";
import { captureBackendException } from "@backend/utils/backend-error-tracking.utils";
import { CLIENT_IP_HEADER, describeClientDevice } from "@backend/utils/client-info.utils";
import { logger } from "@backend/utils/logger.utils";
import { oauthProvider } from "@better-auth/oauth-provider";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@connected-repo/zod-schemas/account.zod";
import { themeSettingZod } from "@connected-repo/zod-schemas/enums.zod";
import { uniqueTimeArrayZod, zString, zTimezone } from "@connected-repo/zod-schemas/zod_utils";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { bearer } from "better-auth/plugins";
import { apple, type GoogleOptions } from "better-auth/social-providers";
import { generateAppleClientSecret } from "./lib/apple.lib";
import { googleProviderForAudience } from "./lib/native_google.lib";
import { orchidAdapter } from "./orchid-adapter/factory.orchid_adapter";
import { chargeAuthAttempt } from "./services/attempt_limits.auth.service";
import { sendAuthEmail } from "./services/auth_email.auth.service";
import {
	markSessionRevoked,
	SESSION_COOKIE_CACHE_SECONDS,
} from "./services/revoked_sessions.auth.service";
import { assertUserImage, withUsableImage } from "./services/user_image.auth.service";

// Apple Client Secret is a short-lived JWT (currently signed with a 1h expiry in
// apple.lib.ts). We cache the generated secret alongside its expiry and rebuild
// it lazily inside the auth `hooks.before` handler when it's within 60s of
// expiring. Without this, a long-lived process would keep serving an expired
// JWT and Apple would reject every /sign-in/social call with `invalid_client`.
const APPLE_SECRET_TTL_MS = 60 * 60 * 1000; // must stay <= JWT expiry in apple.lib.ts
const APPLE_SECRET_REFRESH_MARGIN_MS = 60 * 1000;

let appleClientSecretCache: { secret: string; expiresAt: number } | undefined;
let appleClientSecretInflight: Promise<string | undefined> | undefined;

async function getAppleClientSecret(): Promise<string | undefined> {
	if (!env.APPLE_CLIENT_ID || !env.APPLE_TEAM_ID || !env.APPLE_KEY_ID || !env.APPLE_PRIVATE_KEY) {
		return undefined;
	}

	const now = Date.now();
	if (
		appleClientSecretCache &&
		now < appleClientSecretCache.expiresAt - APPLE_SECRET_REFRESH_MARGIN_MS
	) {
		return appleClientSecretCache.secret;
	}

	// De-dupe concurrent refreshes.
	if (appleClientSecretInflight) {
		return appleClientSecretInflight;
	}

	appleClientSecretInflight = (async () => {
		try {
			const secret = await generateAppleClientSecret({
				clientId: env.APPLE_CLIENT_ID as string,
				teamId: env.APPLE_TEAM_ID as string,
				keyId: env.APPLE_KEY_ID as string,
				privateKey: env.APPLE_PRIVATE_KEY as string,
			});
			appleClientSecretCache = {
				secret,
				expiresAt: Date.now() + APPLE_SECRET_TTL_MS,
			};
			return secret;
		} catch (err) {
			logger.error({ err }, "Failed to generate Apple Client Secret");
			return undefined;
		} finally {
			appleClientSecretInflight = undefined;
		}
	})();

	return appleClientSecretInflight;
}

// TODO: Instrument Better Auth with OpenTelemetry for automatic tracing
// This will automatically create spans for all auth operations including:
// - OAuth flows (initiate, callback) with user IDs
// - Email signin/signup with user IDs
// - Session management (get, list, revoke)
// - Account management (link, unlink, update, delete)
// - Password management (change, set, reset)
// - Email verification

/**
 * Where the public can reach the app, a password account signs in only once
 * its address is confirmed from the inbox (ADR-020, owner 2026-12-07).
 * Development and tests skip that, so a developer and the browser tests sign
 * up without an email provider.
 */
const REQUIRE_EMAIL_VERIFICATION = isProd || isStaging;

/** Confirmation and reset links work for one hour. */
const AUTH_LINK_SECONDS = 60 * 60;

// The web Google client. Native apps sign in with an id token issued to
// their own client id; `hooks.before` swaps in a provider built for that id
// for the one request (native_google.lib.ts).
const googleWebOptions = {
	clientId: env.GOOGLE_WEB_CLIENT_ID,
	clientSecret: env.GOOGLE_WEB_CLIENT_SECRET,
	prompt: "select_account",
	redirectURI: `${env.VITE_API_URL}/api/auth/callback/google`,
} satisfies GoogleOptions;

export const auth = betterAuth({
	account: {
		modelName: "accounts",
		// Google's and Apple's access and refresh tokens rest encrypted with
		// BETTER_AUTH_SECRET: a database copy must not hand out working tokens.
		// Rotating the secret makes stored tokens unreadable (they are
		// rewritten at the next sign-in; the template never reads them).
		encryptOAuthTokens: true,
		// Fresh provider tokens on every sign-in (Better Auth's default, stated).
		updateAccountOnSignIn: true,
	},
	advanced: {
		// Better Auth skips its Origin check under NODE_ENV=test unless told
		// otherwise; the tests run it as production does, so a request production
		// would refuse fails here first.
		disableOriginCheck: false,
		// A stack that shares its parent domain with another (staging next to
		// production) names its cookies apart. Never change on a live stack:
		// everyone is signed out.
		...(env.AUTH_COOKIE_PREFIX ? { cookiePrefix: env.AUTH_COOKIE_PREFIX } : {}),
		// `.<root>`: the OAuth callback lands on the shared app host and team
		// hosts (`<slug>.<root>`) must read the same session cookie.
		crossSubDomainCookies: {
			enabled: Boolean((isProd || isStaging) && env.PROD_COOKIE_DOMAIN),
			domain: env.PROD_COOKIE_DOMAIN,
		},
		defaultCookieAttributes: {
			httpOnly: true,
			// Secure in every real deployment (prod + staging), both served over
			// HTTPS. Left off only for local dev/test over http://localhost.
			secure: isProd || isStaging,
		},
		// Better Auth's limiter and sessions.ip_address use the address the
		// server stamped (main.handler.ts), never a client-sent header.
		ipAddress: {
			ipAddressHeaders: [CLIENT_IP_HEADER],
		},
		database: {
			// Setting generateId to false allows your database handle all ID generation
			generateId: false,
		},
	},
	baseURL: env.VITE_API_URL,
	basePath: "/api/auth",
	database: orchidAdapter(db),
	databaseHooks: {
		account: {
			create: {
				// Better Auth links a Google/Apple sign-in to an existing user with
				// the same address when the provider says the address is verified,
				// then marks that user verified. If the existing user is NOT
				// verified, someone created it without proving the address (a
				// password sign-up whose confirmation link was never followed).
				// Their password and sessions must not survive into the real
				// owner's account: drop them before the link is written. The owner
				// sets their own password with "Forgot password?".
				before: async (account, endpoint) => {
					if (account.providerId === "credential") return;
					const owner = await db.users.findOptional(account.userId).select("emailVerified");
					// A brand-new user (created in the same transaction) or an
					// already-verified one: nothing to evict.
					if (!owner || owner.emailVerified) return;
					await db.accounts.where({ userId: account.userId, providerId: "credential" }).delete();
					if (endpoint) {
						// Through Better Auth, so its session-delete hooks run.
						await endpoint.context.internalAdapter.deleteUserSessions(account.userId);
					} else {
						// Orchid runs no Better Auth hook: record the ended sessions here.
						const ended = await db.sessions
							.unscope("default")
							.where({ userId: account.userId })
							.pluck("id");
						await db.sessions.unscope("default").where({ userId: account.userId }).delete();
						await Promise.all(ended.map((id) => markSessionRevoked(id)));
					}
				},
			},
		},
		session: {
			create: {
				// Every session records the device it was opened on: the device key
				// (so signing it out can turn its push off) and what the user agent says.
				// NOT `deviceFingerprint`: nothing reads it since the session-security
				// middleware dropped its fingerprint check, and the column stays unused.
				before: async (session, ctx) => {
					const headers = ctx?.headers;
					if (!headers) return;
					return {
						data: { ...session, ...describeClientDevice(headers), deviceKey: deviceKeyOf(headers) },
					};
				},
				// A sign-in on a device whose account was purged earlier means
				// someone uses that browser now: it must not be erased later.
				// And signing in during the grace period cancels a requested
				// deletion (ADR-046, owner 2026-12-07).
				after: async (session) => {
					const deviceKey = session.deviceKey;
					if (typeof deviceKey === "string" && deviceKey) {
						await db.erasedDeviceKeys.where({ deviceKey }).delete();
					}
					await cancelDeletionOnSignIn(session.userId);
				},
			},
			delete: {
				// Every ended session (sign-out, revoke, account-link eviction):
				// refuse its cookie copy at once (auth.middleware.ts).
				after: async (session) => {
					await markSessionRevoked(session.id);
				},
			},
		},
		user: {
			create: { before: async (user) => ({ data: withUsableImage(user) }) },
			update: { before: async (user) => assertUserImage(user) },
		},
	},
	// Email and password beside Google and Apple (ADR-020, owner 2026-12-07).
	// A password proves nothing about who owns the address, so in production
	// and staging the account signs in only once the address is confirmed,
	// and a Google/Apple link onto an unconfirmed account drops its password
	// first (account.create.before above). Better Auth keeps the password as a
	// salted scrypt hash in `accounts.password`, never the password itself.
	// Limits per address and per client address: hooks.before below.
	emailAndPassword: {
		enabled: true,
		minPasswordLength: PASSWORD_MIN_LENGTH,
		maxPasswordLength: PASSWORD_MAX_LENGTH,
		requireEmailVerification: REQUIRE_EMAIL_VERIFICATION,
		autoSignIn: !REQUIRE_EMAIL_VERIFICATION,
		// A reset ends every session of the account: whoever knew the old
		// password is signed out everywhere.
		revokeSessionsOnPasswordReset: true,
		resetPasswordTokenExpiresIn: AUTH_LINK_SECONDS,
		sendResetPassword: async ({ user, url }) => {
			await sendAuthEmail({ kind: "reset", user, url });
		},
	},
	emailVerification: {
		sendOnSignUp: REQUIRE_EMAIL_VERIFICATION,
		// The right password on an unconfirmed address sends a new link
		// (bounded by the sign-in limit per address).
		sendOnSignIn: REQUIRE_EMAIL_VERIFICATION,
		autoSignInAfterVerification: true,
		expiresIn: AUTH_LINK_SECONDS,
		sendVerificationEmail: async ({ user, url }) => {
			await sendAuthEmail({ kind: "verify", user, url });
		},
	},
	// Mobile clients send the signed token from the `set-auth-token` response
	// header. A raw sessions.token (stored in plain text) is not accepted.
	plugins: [
		bearer({ requireSignature: true }),
		// Connected apps (ADR-045): AI apps sign in to a person's own account
		// and work through the application MCP at /mcp. The choices are
		// explained in `modules/user_mcp/oauth.user_mcp.config.ts`.
		oauthProvider({
			loginPage: `${env.WEBAPP_URL}/auth/login`,
			consentPage: `${env.WEBAPP_URL}/oauth/consent`,
			scopes: [...OAUTH_SCOPES],
			clientRegistrationDefaultScopes: [...OAUTH_SCOPES],
			allowDynamicClientRegistration: true,
			allowUnauthenticatedClientRegistration: true,
			// An app on the person's computer (Claude Code, Cursor) registers a
			// loopback http redirect URI: that makes it a native client (RFC 8252).
			clientRegistrationDefaultApplicationType: "infer",
			grantTypes: ["authorization_code", "refresh_token"],
			disableJwtPlugin: true,
			// Tokens are issued only for the application MCP (RFC 8707). Every
			// client may ask for it: there is no other resource to keep apart.
			resources: userMcpAudiences(),
			enforcePerClientResources: false,
			accessTokenExpiresIn: ACCESS_TOKEN_SECONDS,
			refreshTokenExpiresIn: REFRESH_TOKEN_SECONDS,
			storeTokens: { hash: async (token) => hashOAuthToken(token) },
			prefix: { ...OAUTH_TOKEN_PREFIX },
			schema: {
				oauthClient: { modelName: "oauthClients" },
				oauthAccessToken: { modelName: "oauthAccessTokens" },
				oauthRefreshToken: { modelName: "oauthRefreshTokens" },
				oauthConsent: { modelName: "oauthConsents" },
				oauthResource: { modelName: "oauthResources" },
				oauthClientResource: { modelName: "oauthClientResources" },
				oauthClientAssertion: { modelName: "oauthClientAssertions" },
			},
		}),
	],
	hooks: {
		before: createAuthMiddleware(async (ctx) => {
			// The password door's limits, per address and per client address,
			// before Better Auth hashes anything or sends an email. HTTP
			// requests only: the server's own `auth.api` calls are not attempts.
			const retryAfterSeconds = ctx.request
				? await chargeAuthAttempt({
						path: ctx.path,
						email: ctx.body?.email,
						ip: ctx.headers?.get(CLIENT_IP_HEADER) ?? null,
					})
				: null;
			if (retryAfterSeconds !== null) {
				throw new APIError(
					"TOO_MANY_REQUESTS",
					{
						code: "TOO_MANY_ATTEMPTS",
						message: `Too many attempts. Try again in ${retryAfterSeconds} seconds.`,
					},
					{ "Retry-After": String(retryAfterSeconds) },
				);
			}

			// Apps register through oauth_registration.handler.ts, which calls the
			// provider from the server (no request) with its own limits. Reached
			// over HTTP without a session, the provider's endpoint takes public
			// clients only.
			if (ctx.path === "/oauth2/register" && ctx.request) {
				const method: unknown = ctx.body?.token_endpoint_auth_method;
				if (method !== "none" && !(await getSessionFromCtx(ctx))) {
					throw new APIError("UNAUTHORIZED", {
						error: "invalid_client_metadata",
						error_description: "Register a confidential client at the registration endpoint.",
					});
				}
			}

			const appleClientSecret = await getAppleClientSecret();

			// Each request gets its own copy of the auth context, so providers
			// put in `ctx.context.socialProviders` here exist for this request
			// only. Never edit a provider object found in that list: it is
			// shared by every request, and better-auth reads a provider's
			// settings from the options it was built with, not from the object.

			// 1. Native iOS Apple provider, built with the current client secret.
			if (env.APPLE_APP_BUNDLE_ID && appleClientSecret) {
				ctx.context.socialProviders = [
					...ctx.context.socialProviders,
					{
						...apple({
							clientId: env.APPLE_APP_BUNDLE_ID,
							clientSecret: appleClientSecret,
							appBundleIdentifier: env.APPLE_APP_BUNDLE_ID,
						}),
						id: "apple_ios",
					},
				];
			}

			// 2. Native Google: an id token from the iOS or Android app is
			// verified against the client id it was issued to.
			if (ctx.path.endsWith("/sign-in/social") && ctx.method === "POST") {
				const idToken: unknown = ctx.body?.idToken?.token ?? ctx.body?.idToken;
				if (typeof idToken === "string") {
					try {
						const { decodeJwt } = await import("jose");
						const nativeGoogle = googleProviderForAudience(
							googleWebOptions,
							decodeJwt(idToken).aud,
							[env.GOOGLE_IOS_CLIENT_ID, env.GOOGLE_ANDROID_CLIENT_ID],
						);
						if (nativeGoogle) {
							ctx.context.socialProviders = ctx.context.socialProviders.map((p) =>
								p.id === "google" ? nativeGoogle : p,
							);
						}
					} catch {
						// Not a JWT: better-auth refuses it during verification.
					}
				}
			}
		}),
	},
	// Leads to session leakage. Probably need to check the adapter implementation first.
	// experimental: {
	// 	joins: true,
	// },
	logger: {
		disabled: false,
		disableColors: !isDev,
		// Level is handled in logger utility.
		level: isTest ? "error" : "debug",
		log: (level, message, ...args) => {
			// better-auth may pass Error objects or plain objects as trailing args.
			// Extract the first Error separately so pino serializes its stack,
			// and expose remaining args in a stable `details` field instead of
			// numeric-key spreading them (which loses everything on Error instances).
			const firstErr = args.find((a) => a instanceof Error) as Error | undefined;
			const otherArgs = args.filter((a) => a !== firstErr);
			const payload: Record<string, unknown> = {
				module: "better-auth",
				details: otherArgs.length ? otherArgs : undefined,
				err: firstErr,
			};
			switch (level) {
				case "debug":
					logger.debug(payload, message);
					break;
				case "info":
					logger.info(payload, message);
					break;
				case "warn":
					logger.warn(payload, message);
					break;
				case "error":
					logger.error(payload, message);
					// Better Auth answers its own failures and only logs them, so they
					// never became Sentry issues; an error it logs is one now. From
					// MyPropInfo's Sentry sweep (3f4b66de).
					captureBackendException(firstErr ?? new Error(`better-auth: ${message}`), {
						captureAll: true,
						tags: { handler: "better-auth" },
					});
					break;
				default:
					logger.info(payload, message);
			}
		},
	},
	onAPIError: {
		errorURL: `${env.WEBAPP_URL}/auth/error`,
	},
	rateLimit: {
		// Better Auth's own per-process burst limiter on /api/auth/* (its
		// defaults: 3 sign-ins per 10 s per IP, 100 requests per 10 s). Off in
		// test mode, where the e2e suite signs several test users in a row.
		// The app's own limits are the Redis buckets (rate_limit.service.ts).
		enabled: !isTest,
		window: 10,
		max: 100,
		storage: "memory",
	},
	secret: env.BETTER_AUTH_SECRET,
	session: {
		// Sessions already live in the database (there is no secondaryStorage);
		// stated because the OAuth provider refuses to start without it.
		storeSessionInDatabase: true,
		expiresIn: 60 * 60 * 24 * 30, // 30 days
		updateAge: 60 * 60 * 24, // 24 hours
		cookieCache: {
			enabled: true,
			maxAge: SESSION_COOKIE_CACHE_SECONDS,
		},
		modelName: "sessions",
		additionalFields: {
			browser: {
				type: "string",
				required: false,
				input: false,
			},
			os: {
				type: "string",
				required: false,
				input: false,
			},
			device: {
				type: "string",
				required: false,
				input: false,
			},
			deviceFingerprint: {
				type: "string",
				required: false,
				input: false,
			},
			deviceKey: {
				type: "string",
				required: false,
				input: false,
			},
			markedInvalidAt: {
				type: "date",
				required: false,
				defaultValue: null,
				input: false, // Don't allow user input for soft delete timestamp
			},
		},
	},
	socialProviders: {
		google: googleWebOptions,
	},
	telemetry: {
		enabled: false,
	},
	// The explicit origins, plus this request's own team host when it is the
	// host of a live team (never a `*.<root>` wildcard: a subdomain that is not
	// a team must not pass the POST origin check or be a `callbackURL`).
	// better-auth calls this per request and merges plugin origins into it.
	trustedOrigins: async (request) => [
		...allowedOrigins,
		...(await teamOriginsForAuthRequest(request)),
	],
	user: {
		changeEmail: {
			enabled: false, // Disable email changes for simplicity
		},
		additionalFields: {
			timezone: {
				defaultValue: "Etc/UTC",
				input: true,
				required: true,
				type: "string",
				validator: {
					input: zTimezone,
					// Lenient on read: a stored zone must never fail a session fetch.
					output: zString,
				},
			},
			themeSetting: {
				type: "string",
				required: true,
				defaultValue: "system",
				input: true,
				validator: {
					input: themeSettingZod,
					output: themeSettingZod,
				},
			},
			journalReminderTimes: {
				type: "string[]",
				required: true,
				defaultValue: [],
				input: true,
				validator: {
					input: uniqueTimeArrayZod,
					output: uniqueTimeArrayZod,
				},
			},
			activeTeamAppId: {
				type: "string",
				required: false,
				defaultValue: null,
				input: false,
			},
			// Account lifecycle (written only by the server: input false).
			deletionRequestedAt: {
				type: "date",
				required: false,
				defaultValue: null,
				input: false,
			},
			legalAcceptedVersion: {
				type: "string",
				required: false,
				defaultValue: null,
				input: false,
			},
			legalAcceptedAt: {
				type: "date",
				required: false,
				defaultValue: null,
				input: false,
			},
			// The phone columns stay on the user row (team invitations by phone,
			// the super-admin phone allowlist). No route writes them: phone
			// sign-in is not offered. Declared here so the session user keeps them.
			phoneNumber: {
				type: "string",
				required: false,
				defaultValue: null,
				input: false,
			},
			phoneNumberVerified: {
				type: "boolean",
				required: false,
				defaultValue: false,
				input: false,
			},
		},
		modelName: "users",
	},
	verification: {
		modelName: "verifications",
	},
});

export type BetterAuthSession = typeof auth.$Infer.Session;
