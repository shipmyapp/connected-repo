// OpenTelemetry and Sentry, started before the HTTP server (or any instrumented
// module) loads: the instrumentations patch `http`, `pg` and `ioredis` as they
// are required.
//
// OpenTelemetry owns tracing (ADR-058): our NodeSDK makes the spans, samples
// them and sends them over OTLP to Sentry's OTLP endpoint (from SENTRY_DSN),
// or to OTLP_TRACES_URL. Sentry 11 handles errors and profiles: it makes and
// sends no span of its own (`tracesSampleRate` stays unset), ties errors to
// the active OpenTelemetry span (`openTelemetryIntegration`), and profiles
// while a sampled span runs (`sentrySpanProcessor` fires its span hooks).
import { readFileSync } from "node:fs";
import { IncomingMessage } from "node:http";
import path from "node:path";
import { env, isProd } from "@backend/configs/env.config";
import { scrubbingExporter } from "@backend/utils/scrub_span_exporter.utils";
import { sentrySpanProcessor } from "@backend/utils/sentry_span_processor.utils";
import { sentryTracePropagator } from "@backend/utils/sentry_trace_propagator.utils";
import { normalizeUrl, normalizeUrlPath } from "@backend/utils/sentry_url_template";
import { isUntracedPath, traceSampler } from "@backend/utils/trace_sampler.utils";
import {
	CompositePropagator,
	W3CBaggagePropagator,
	W3CTraceContextPropagator,
} from "@opentelemetry/core";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { HttpInstrumentation } from "@opentelemetry/instrumentation-http";
import { IORedisInstrumentation } from "@opentelemetry/instrumentation-ioredis";
import { PgInstrumentation } from "@opentelemetry/instrumentation-pg";
import { resourceFromAttributes } from "@opentelemetry/resources";
import { NodeSDK } from "@opentelemetry/sdk-node";
import { BatchSpanProcessor } from "@opentelemetry/sdk-trace";
import { ORPCInstrumentation } from "@orpc/otel";
import * as Sentry from "@sentry/node";
import { nodeProfilingIntegration } from "@sentry/profiling-node";

/**
 * Headers whose values may reach Sentry on an error. Everything else
 * (cookies, `Authorization`, `x-api-key`, `x-tbus-*`, the device header,
 * forwarding and client-IP headers) is sent as a name only. An allow list,
 * so a new credential header is never sent by mistake.
 */
const HARMLESS_REQUEST_HEADERS = ["accept", "content-type", "content-length", "user-agent"];
const HARMLESS_RESPONSE_HEADERS = ["content-type", "content-length"];

/**
 * Everything the SDK may collect on its own, set explicitly: Sentry 11
 * collects user info, cookies, headers, bodies and database query data
 * unless told otherwise. The user is named by id alone (`Sentry.setUser`).
 */
const BACKEND_DATA_COLLECTION = {
	userInfo: false,
	cookies: false,
	httpHeaders: {
		request: { allow: HARMLESS_REQUEST_HEADERS },
		response: { allow: HARMLESS_RESPONSE_HEADERS },
	},
	httpBodies: [],
	urlQueryParams: false,
	graphQL: { document: false, variables: false },
	genAI: { inputs: false, outputs: false },
	mcp: { inputs: false, outputs: false },
	databaseQueryData: false,
	queues: false,
	stackFrameVariables: false,
} satisfies Sentry.NodeOptions["dataCollection"];

const readTrimmed = (file: string): string | undefined => {
	try {
		return readFileSync(file, "utf8").trim() || undefined;
	} catch {
		return undefined;
	}
};

const packageVersion = (file: string): string | undefined => {
	const text = readTrimmed(file);
	if (!text) return undefined;
	const parsed: { version?: unknown } = JSON.parse(text);
	return typeof parsed.version === "string" ? parsed.version : undefined;
};

/**
 * `<OTEL_SERVICE_NAME>@<short commit>`: the image build writes the commit to
 * `.build-sha` (apps/backend/Dockerfile), so every deploy is its own release.
 * SENTRY_RELEASE, when set, wins. A build without git, or a local run, falls
 * back to the package version.
 */
const sentryRelease = (): string | undefined => {
	if (env.SENTRY_RELEASE) return env.SENTRY_RELEASE;
	// dist/otel.sdk.js (or src/otel.sdk.ts under tsx) → apps/backend
	const backendDir = path.resolve(__dirname, "..");
	const version =
		readTrimmed(path.join(backendDir, ".build-sha")) ??
		packageVersion(path.join(backendDir, "package.json"));
	return version ? `${env.OTEL_SERVICE_NAME}@${version}` : undefined;
};

const release = sentryRelease();
const environment = env.SENTRY_ENVIRONMENT || env.NODE_ENV;
const profileSessionSampleRate = env.SENTRY_PROFILES_SAMPLE_RATE ?? 0;

Sentry.init({
	dsn: env.SENTRY_DSN,
	// `enabled: false` makes every Sentry.* call a no-op, so the SDK is safe to
	// keep wired up everywhere even when no DSN is configured (CI, local dev).
	enabled: Boolean(env.SENTRY_DSN),
	environment,
	release,
	sampleRate: 1.0,
	// Sentry makes no spans; ours go over OTLP. No `tracesSampleRate` or
	// `tracesSampler` here, but Sentry reads SENTRY_TRACES_SAMPLE_RATE (our
	// sampler's rate) from the environment itself and would then add its own
	// HTTP, Postgres and Redis span integrations and send their spans beside
	// ours: the defaults are taken without them. Its channel injection only
	// feeds those integrations, so it is off too.
	defaultIntegrations: Sentry.getDefaultIntegrationsWithoutPerformance(),
	enableRuntimeChannelInjection: false,
	dataCollection: BACKEND_DATA_COLLECTION,
	integrations: [
		// Errors carry the trace and span id of the active OpenTelemetry span.
		Sentry.openTelemetryIntegration(),
		// Request data and an isolation scope per request for errors; the spans
		// and trace propagation are OpenTelemetry's. Bodies are never read.
		Sentry.httpIntegration({ spans: false, tracePropagation: false, maxRequestBodySize: "none" }),
		...(profileSessionSampleRate > 0 ? [nodeProfilingIntegration()] : []),
		// Pino → Sentry as breadcrumbs (not events or Logs) is wired in
		// utils/logger.utils.ts. No logging integration is added here, so
		// nothing reaches Sentry Logs.
	],
	// Profiling while a sampled span runs, per process at this rate. Off unless set.
	profileSessionSampleRate,
	profileLifecycle: "trace",
	// Collapse ULID/UUID/6+digit path segments to `:id` so events group by
	// URL shape rather than by unique row id; the query string is dropped.
	beforeSend: (event) => {
		if (event.transaction) {
			event.transaction = normalizeUrlPath(event.transaction).replace(/\?.*$/, "");
		}
		if (event.request?.url) {
			event.request.url = normalizeUrl(event.request.url);
		}
		if (event.request) delete event.request.query_string;
		return event;
	},
});

/**
 * Where spans go: OTLP_TRACES_URL when set, else Sentry's OTLP endpoint for
 * the DSN. Sentry's auth header goes along whenever there is a DSN.
 */
const sentryOtlp = env.SENTRY_DSN ? Sentry.getOtlpTracesEndpoint(env.SENTRY_DSN) : undefined;
const otlpUrl = env.OTLP_TRACES_URL ?? sentryOtlp?.url;

/** A request to Sentry's ingest (errors, profiles): never a span of its own. */
const SENTRY_ENVELOPE_PATH = /\/api\/\d+\/envelope\/?$/;

/** The request's path with ids collapsed to `:id`: what a server span is named by. */
const routeOf = (request: { url?: string }): string =>
	normalizeUrlPath(new URL(request.url ?? "/", "http://localhost").pathname);

const otelNodeSdk = otlpUrl
	? new NodeSDK({
			resource: resourceFromAttributes({
				"service.name": env.OTEL_SERVICE_NAME,
				// Sentry's OTLP intake takes the environment from here (the release
				// only from a span attribute: sentrySpanProcessor).
				"deployment.environment": environment,
			}),
			sampler: traceSampler(env.SENTRY_TRACES_SAMPLE_RATE ?? (isProd ? 0.1 : 1.0)),
			// W3C `traceparent` and `baggage` in and out, plus Sentry's `sentry-trace`.
			textMapPropagator: new CompositePropagator({
				propagators: [
					new W3CTraceContextPropagator(),
					new W3CBaggagePropagator(),
					sentryTracePropagator,
				],
			}),
			spanProcessors: [
				sentrySpanProcessor({ release }),
				new BatchSpanProcessor({
					exporter: scrubbingExporter(
						new OTLPTraceExporter({ url: otlpUrl, headers: sentryOtlp?.headers }),
					),
				}),
			],
			instrumentations: [
				// No `enhancedDatabaseReporting`: it would attach every bound value.
				new PgInstrumentation({ requireParentSpan: true }),
				// The command only: its arguments are data (rate-limit keys name users).
				new IORedisInstrumentation({
					requireParentSpan: true,
					dbStatementSerializer: (command) => command,
				}),
				new HttpInstrumentation({
					// Decided before the span exists: an untraced path never starts one.
					ignoreIncomingRequestHook: (request) => isUntracedPath(routeOf(request)),
					ignoreOutgoingRequestHook: (request) =>
						SENTRY_ENVELOPE_PATH.test(String(request.path ?? "").split("?")[0] ?? ""),
					// The server span is named "POST"/"GET" and carries only `url.path`;
					// Sentry names and groups by the route (ids collapsed to `:id`).
					startIncomingSpanHook: (request) => ({ "http.route": routeOf(request) }),
					applyCustomAttributesOnSpan: (span, request) => {
						if (!(request instanceof IncomingMessage)) return;
						span.updateName(`${request.method ?? "GET"} ${routeOf(request)}`);
					},
				}),
			],
		})
	: undefined;

if (otelNodeSdk) {
	otelNodeSdk.start();
	// oRPC makes its procedure spans through `@opentelemetry/api` (its ESM
	// copy, a module instance apart from ours): enabled only once the tracer
	// provider is registered, or its tracer stays a no-op.
	new ORPCInstrumentation().enable();
}

/** Sends the spans still buffered and stops tracing. Called once, at shutdown. */
export async function closeTracing(): Promise<void> {
	await otelNodeSdk?.shutdown();
}

// One line on every start, whatever LOG_LEVEL says, so a container's output
// always shows whether errors and traces can reach Sentry.
console.info(
	env.SENTRY_DSN && Sentry.isInitialized()
		? `Sentry: on (environment ${environment}, release ${release ?? "unset"})`
		: "Sentry: off (SENTRY_DSN is empty)",
);
console.info(
	otlpUrl
		? `Traces: OTLP to ${env.OTLP_TRACES_URL ? "OTLP_TRACES_URL" : "Sentry"}`
		: "Traces: off (no SENTRY_DSN or OTLP_TRACES_URL)",
);
