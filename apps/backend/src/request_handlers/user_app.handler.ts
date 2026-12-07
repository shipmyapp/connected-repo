import { MINIMUM_APP_BUILD } from "@backend/configs/compat.config";
import { isDev, isProd, isStaging } from "@backend/configs/env.config";
import { isAllowedCredentialedOrigin } from "@backend/modules/teams/services/branding.teams.service";
import { userAppRouter } from "@backend/routers/user_app/user_app.router";
import { isBearerOnlyRequest } from "@backend/utils/bearer.utils";
import { APP_BODY_LIMIT_BYTES } from "@backend/utils/body_limit.utils";
import { TRACE_HEADERS_ALLOW, TRACE_HEADERS_EXPOSE } from "@backend/utils/cors.utils";
import { handleBoundaryError } from "@backend/utils/errorParser";
import { logger } from "@backend/utils/logger.utils";
import {
	APP_BUILD_HEADER,
	isBuildTooOld,
	UPDATE_REQUIRED,
} from "@connected-repo/zod-schemas/devices/app_build.rules";
import { trace } from "@opentelemetry/api";
import { LoggingHandlerPlugin } from "@orpc/experimental-pino";
import { ORPCError } from "@orpc/server";
import { BodyLimitPlugin, RPCHandler } from "@orpc/server/node";
import {
	CORSPlugin,
	RequestHeadersPlugin,
	ResponseHeadersPlugin,
	SimpleCsrfProtectionHandlerPlugin,
	StrictGetMethodPlugin,
} from "@orpc/server/plugins";

export const reactAppHandler = new RPCHandler(userAppRouter, {
	plugins: [
		new BodyLimitPlugin({ maxBodySize: APP_BODY_LIMIT_BYTES }),
		new RequestHeadersPlugin(),
		new ResponseHeadersPlugin(),
		new CORSPlugin({
			// ALLOWED_ORIGINS, plus the host of a live team (never a `*.<root>`
			// wildcard). The super-admin handlers keep the exact list.
			origin: async (origin) => ((await isAllowedCredentialedOrigin(origin)) ? origin : null),
			allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
			allowHeaders: [
				"content-type",
				"authorization",
				"x-csrf-token",
				"x-team-id",
				APP_BUILD_HEADER,
				...TRACE_HEADERS_ALLOW,
			],
			exposeHeaders: [...TRACE_HEADERS_EXPOSE],
			credentials: true,
		}),
		new LoggingHandlerPlugin({
			logger,
			logRequestResponse: isDev,
			logRequestAbort: false,
		}),
		// CSRF protection — disabled in dev for easier testing. Bearer-token
		// callers without cookies (mobile, server-to-server) are excluded: a
		// browser cannot send that request on its own.
		...(isProd || isStaging
			? [
					new SimpleCsrfProtectionHandlerPlugin({
						exclude: async ({ context }) => isBearerOnlyRequest(context.reqHeaders),
					}),
				]
			: []),
		new StrictGetMethodPlugin(),
	],
	interceptors: [
		async ({ request, next }) => {
			const span = trace.getActiveSpan();

			request.signal?.addEventListener("abort", () => {
				span?.addEvent("aborted", { reason: String(request.signal?.reason) });
			});

			// A web build older than the server serves is told to update (426,
			// root ADR-056); the app takes the new version (frontend
			// lib/app-update). Only this handler gates: a request naming no build
			// (the mobile apps, OpenAPI, /mcp, a build from before the header) is
			// never refused. No Clear-Site-Data: "storage" would also delete the
			// device's unsynced offline writes (IndexedDB, OPFS). Thrown outside
			// the try: an expected answer, not an error to report.
			const build = request.headers[APP_BUILD_HEADER];
			if (isBuildTooOld(Array.isArray(build) ? build[0] : build, MINIMUM_APP_BUILD)) {
				throw new ORPCError(UPDATE_REQUIRED, {
					status: 426,
					message: "This version of the app is out of date. Update to continue.",
				});
			}

			try {
				return await next();
			} catch (error) {
				// Enrich CSRF failures with source-identifying headers. The
				// default log line just says "Invalid CSRF token" with an
				// empty req.headers, which makes it impossible to tell whether
				// the caller is our SPA, a Traefik healthcheck, an uptime
				// monitor, or a scanner. Log once per rejection and only for
				// CSRF-related errors so we don't spam the log for auth/etc.
				const errCode = (error as { code?: string })?.code;
				const errMsg = (error as { message?: string })?.message ?? "";
				if (errCode === "CSRF_TOKEN_MISMATCH" || errMsg.toLowerCase().includes("csrf")) {
					// Node HTTP headers: header names are already lowercased,
					// values can be string | string[] | undefined. Collapse
					// arrays for readable log lines.
					const h = (name: string): string | undefined => {
						const v = request.headers[name];
						return Array.isArray(v) ? v.join(", ") : v;
					};
					logger.warn(
						{
							url: request.url,
							method: request.method,
							userAgent: h("user-agent"),
							origin: h("origin"),
							referer: h("referer"),
							forwardedFor: h("x-forwarded-for"),
							realIp: h("x-real-ip"),
							host: h("host"),
						},
						"CSRF rejection — request source details",
					);
				}
				throw handleBoundaryError(error, "user_app");
			}
		},
	],
});
