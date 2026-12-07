// What the backend sends to Sentry, checked against the built server.
//
// A local HTTP server stands in for Sentry. The DSN http://public@127.0.0.1:<port>/1
// makes the Sentry SDK post its envelopes (errors, profile chunks) to
// /api/1/envelope/ there, and our OpenTelemetry SDK export its spans over OTLP
// (JSON) to /api/1/integration/otlp/v1/traces/, the endpoint derived from the
// DSN (ADR-058). The built backend (apps/backend/dist) starts against the test
// database and Redis with that DSN, real requests are made, and everything it
// sent is checked:
//
//   - a team-scoped procedure that reads and writes the database gives one trace:
//     the HTTP server span, the oRPC procedure span under it, Postgres spans under that;
//   - spans leave once, over OTLP with Sentry's auth header: no span or
//     transaction ever reaches the envelope endpoint;
//   - every span carries `sentry.release`; the resource names the service and
//     `deployment.environment`; server spans carry `http.route` and are named
//     by it, Postgres spans carry `db.statement` (copies of `url.path` and
//     `db.query.text`, which the instrumentations write);
//   - no cookie, Authorization, x-api-key, x-tbus-*, device header, body, query
//     string or bound SQL value sent with the requests appears in any span or
//     envelope, and no client IP; Redis spans carry the command only;
//   - ULID path segments arrive as `:id`;
//   - `/health` and `/` are never traced; an idle server sends no span;
//   - a request carrying `sentry-trace` and `baggage`, or only a W3C
//     `traceparent`, continues that trace;
//   - an outbound request carries W3C `traceparent` as well as `sentry-trace`;
//     with OTLP_TRACES_URL set the spans go there instead;
//   - an error thrown in a procedure arrives as an error event of the request's trace;
//   - with SENTRY_PROFILES_SAMPLE_RATE set, trace-lifecycle profiling runs: profile
//     chunks arrive, their profiler id is the one on the request's server span
//     (`sentry.profiler_id`, which links them in Sentry), and their samples fall
//     inside a traced request; unset, no chunk and no profiler id;
//   - without a DSN the server says `Sentry: off` and posts nothing.
//
// It fails when the server sends nothing at all. Needs `yarn build` (or the
// backend's build) and `yarn test:db:setup` first: yarn check:sentry
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";


const backendDir = join(dirname(fileURLToPath(import.meta.url)), "..", "apps", "backend");
const APP_ORIGIN = "http://localhost:5174";

const failures = [];
const check = (ok, message) => {
	if (ok) console.log(`  ok   ${message}`);
	else {
		console.log(`  FAIL ${message}`);
		failures.push(message);
	}
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ── Markers: recognisable values that must never reach Sentry ─────────────
const tag = randomBytes(4).toString("hex");
const MARKERS = {
	cookie: `cookiemarker${tag}`,
	authorization: `authmarker${tag}`,
	apiKey: `apikeymarker${tag}`,
	tbus: `tbusmarker${tag}`,
	device: `devicemarker${tag}`,
	body: `bodymarker${tag}`,
	query: `querymarker${tag}`,
};

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const ulid = () => {
	let time = Date.now();
	let out = "";
	for (let i = 0; i < 10; i++) {
		out = CROCKFORD[time % 32] + out;
		time = Math.floor(time / 32);
	}
	for (const byte of randomBytes(16)) out += CROCKFORD[byte % 32];
	return out;
};

// ── The stand-in for Sentry ──────────────────────────────────────────────
/** Parses one envelope: a header line, then item header + payload pairs. */
const parseEnvelope = (buffer) => {
	const items = [];
	let offset = buffer.indexOf(10);
	const header = JSON.parse(buffer.subarray(0, offset < 0 ? buffer.length : offset).toString());
	offset = offset < 0 ? buffer.length : offset + 1;
	while (offset < buffer.length) {
		let end = buffer.indexOf(10, offset);
		if (end < 0) end = buffer.length;
		const line = buffer.subarray(offset, end).toString().trim();
		offset = end + 1;
		if (!line) continue;
		const itemHeader = JSON.parse(line);
		let payload;
		if (typeof itemHeader.length === "number") {
			payload = buffer.subarray(offset, offset + itemHeader.length);
			offset += itemHeader.length + 1;
		} else {
			let payloadEnd = buffer.indexOf(10, offset);
			if (payloadEnd < 0) payloadEnd = buffer.length;
			payload = buffer.subarray(offset, payloadEnd);
			offset = payloadEnd + 1;
		}
		const text = payload.toString();
		let json;
		try {
			json = JSON.parse(text);
		} catch {
			json = undefined;
		}
		items.push({ type: itemHeader.type, header: itemHeader, text, json });
	}
	return { header, items };
};

/** An OTLP JSON attribute value as a plain value. */
const anyValue = (value) => {
	if (!value || typeof value !== "object") return undefined;
	if ("stringValue" in value) return value.stringValue;
	if ("intValue" in value) return Number(value.intValue);
	if ("doubleValue" in value) return value.doubleValue;
	if ("boolValue" in value) return value.boolValue;
	if ("arrayValue" in value) return (value.arrayValue.values ?? []).map(anyValue);
	return undefined;
};
const attributeMap = (list) =>
	Object.fromEntries((list ?? []).map(({ key, value }) => [key, anyValue(value)]));
/** Unix nanoseconds (a string in OTLP JSON) as seconds. */
const seconds = (unixNano) => Number(BigInt(unixNano ?? 0) / 1000n) / 1e6;

/** One OTLP/HTTP JSON export as flat spans (OTLP kind 2 is SERVER, 3 CLIENT). */
const parseOtlp = (body) =>
	(body.resourceSpans ?? []).flatMap((resourceSpan) => {
		const resource = attributeMap(resourceSpan.resource?.attributes);
		return (resourceSpan.scopeSpans ?? []).flatMap((scopeSpan) =>
			(scopeSpan.spans ?? []).map((span) => ({
				name: span.name,
				kind: span.kind,
				trace_id: span.traceId,
				span_id: span.spanId,
				parent_span_id: span.parentSpanId || undefined,
				start: seconds(span.startTimeUnixNano),
				end: seconds(span.endTimeUnixNano),
				status: span.status?.code,
				attributes: attributeMap(span.attributes),
				resource,
				scope: scopeSpan.scope?.name ?? "",
			})),
		);
	});

const startCaptureServer = async () => {
	const envelopes = [];
	const otlp = [];
	const outbound = [];
	const server = createServer((req, res) => {
		const chunks = [];
		req.on("data", (chunk) => chunks.push(chunk));
		req.on("end", () => {
			let body = Buffer.concat(chunks);
			if (req.headers["content-encoding"] === "gzip") body = gunzipSync(body);
			const raw = body.toString();
			if (req.url?.includes("/otlp/v1/traces") || req.url?.startsWith("/collector/")) {
				let spans = [];
				let error;
				try {
					spans = parseOtlp(JSON.parse(raw));
				} catch (parseError) {
					error = String(parseError);
				}
				otlp.push({ url: req.url, headers: req.headers, raw, spans, error });
			} else if (req.url?.includes("/envelope")) {
				try {
					envelopes.push({ raw, ...parseEnvelope(body) });
				} catch (error) {
					envelopes.push({ raw, header: {}, items: [], error: String(error) });
				}
			} else {
				outbound.push({ url: req.url, headers: req.headers });
			}
			res.writeHead(200, { "content-type": "application/json" });
			res.end("{}");
		});
	});
	await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
	const { port } = server.address();
	return { server, port, envelopes, otlp, outbound };
};

const freePort = async () => {
	const probe = createServer();
	await new Promise((resolve) => probe.listen(0, "127.0.0.1", resolve));
	const { port } = probe.address();
	await new Promise((resolve) => probe.close(resolve));
	return port;
};

// ── The built backend ────────────────────────────────────────────────────
/** Every server this check started, so none outlives it, whatever happens. */
const children = new Set();
process.on("exit", () => {
	for (const child of children) if (child.exitCode === null) child.kill("SIGKILL");
});

const startBackend = async (extraEnv) => {
	const port = await freePort();
	const child = spawn(process.execPath, ["dist/server.js"], {
		cwd: backendDir,
		env: {
			...process.env,
			NODE_ENV: "test",
			IS_E2E_TEST: "true",
			PORT: String(port),
			HOST: "127.0.0.1",
			LOG_LEVEL: "warn",
			// The proxy's x-forwarded-for is trusted, so 203.0.113.77 is the client IP.
			TRUSTED_PROXY_COUNT: "1",
			SENTRY_DSN: "",
			SENTRY_TRACES_SAMPLE_RATE: "1",
			SENTRY_PROFILES_SAMPLE_RATE: "",
			...extraEnv,
		},
		stdio: ["ignore", "pipe", "pipe"],
	});
	children.add(child);
	let output = "";
	child.stdout.on("data", (chunk) => {
		output += chunk;
	});
	child.stderr.on("data", (chunk) => {
		output += chunk;
	});
	const exited = new Promise((resolve) => child.on("exit", resolve));
	const deadline = Date.now() + 60_000;
	const base = `http://127.0.0.1:${port}`;
	// Ready when /health answers (never traced, so it adds nothing to check).
	for (;;) {
		if (child.exitCode !== null) throw new Error(`backend exited during boot:\n${output}`);
		if (Date.now() > deadline) throw new Error(`backend did not start in 60 s:\n${output}`);
		const up = await fetch(`${base}/health`).then(
			(response) => response.ok,
			() => false,
		);
		if (up) break;
		await sleep(200);
	}
	return {
		base,
		output: () => output,
		stop: async () => {
			child.kill("SIGTERM");
			await Promise.race([exited, sleep(20_000)]);
			if (child.exitCode === null) child.kill("SIGKILL");
		},
	};
};


// ── Helpers over what arrived ────────────────────────────────────────────
const allItems = (envelopes) => envelopes.flatMap((envelope) => envelope.items);
/** Spans or transactions that reached the envelope endpoint: there must be none. */
const envelopeSpans = (envelopes) =>
	allItems(envelopes).filter((item) => item.type === "span" || item.type === "transaction");
/** Every span exported over OTLP. */
const otlpSpans = (exports) => exports.flatMap((entry) => entry.spans);
const events = (envelopes) =>
	allItems(envelopes).filter((item) => item.type === "event" && item.json);
const profileChunks = (envelopes) =>
	allItems(envelopes).filter((item) => item.type === "profile_chunk" && item.json);
const attr = (span, key) => span.attributes?.[key];
const isServer = (span) => span.kind === 2;
const isDb = (span) =>
	attr(span, "db.system") !== undefined || attr(span, "db.system.name") !== undefined;
const isRedis = (span) => attr(span, "db.system") === "redis" || attr(span, "db.system.name") === "redis";
const urlPath = (span) => String(attr(span, "url.path") ?? attr(span, "http.target") ?? "");
const statusCode = (span) =>
	Number(attr(span, "http.response.status_code") ?? attr(span, "http.status_code") ?? 0);
const describe = (spans) =>
	spans.map((s) => `${s.name}${s.parent_span_id ? "" : " [root]"}`).join(", ") || "none";

const waitFor = async (predicate, ms) => {
	const deadline = Date.now() + ms;
	while (Date.now() < deadline) {
		if (predicate()) return true;
		await sleep(200);
	}
	return predicate();
};

// ── The requests ─────────────────────────────────────────────────────────
const json = (body) => JSON.stringify({ json: body });

const signUp = async (base) => {
	const email = `sentry-check-${tag}@example.com`;
	const password = `pw-${tag}-pw-${tag}`;
	const response = await fetch(`${base}/api/auth/sign-up/email`, {
		method: "POST",
		headers: { "content-type": "application/json", origin: APP_ORIGIN },
		body: JSON.stringify({ email, password, name: "Sentry Check" }),
	});
	if (!response.ok) throw new Error(`sign-up failed: ${response.status} ${await response.text()}`);
	const cookie = response.headers
		.getSetCookie()
		.map((line) => line.split(";")[0])
		.join("; ");
	const session = await fetch(`${base}/api/auth/get-session`, {
		headers: { cookie, origin: APP_ORIGIN },
	}).then((r) => r.json());
	// The personal team made at sign-up.
	const teams = await fetch(`${base}/api/user-app/teams/getMyTeams`, {
		headers: { cookie, origin: APP_ORIGIN },
	}).then((r) => r.json());
	const teamId = session?.user?.activeTeamAppId ?? teams?.json?.[0]?.id;
	if (!teamId) throw new Error(`no team after sign-up: ${JSON.stringify(teams)}`);
	return { cookie, teamId, email, password, userId: session.user.id };
};

const main = async () => {
	const capture = await startCaptureServer();
	const dsn = `http://public@127.0.0.1:${capture.port}/1`;

	// 1. With a DSN and profiling on.
	console.log("Backend with a DSN:");
	const backend = await startBackend({ SENTRY_DSN: dsn, SENTRY_PROFILES_SAMPLE_RATE: "1" });
	const bootOutput = backend.output();
	check(/Sentry: on \(environment test, release /.test(bootOutput), "boot line says Sentry: on");
	check(bootOutput.includes("Traces: OTLP to Sentry"), "boot line says traces go to Sentry over OTLP");
	const release = /Sentry: on \(environment test, release ([^)\s]+)\)/.exec(bootOutput)?.[1];

	// Idle: the pg-tbus poller and the crons run, nothing is traced. The batch
	// processor exports every 5 s, so wait past one export.
	await sleep(4000);
	await fetch(`${backend.base}/health`);
	await fetch(`${backend.base}/`);
	await sleep(6000);
	const idleSpans = otlpSpans(capture.otlp);
	check(
		idleSpans.length === 0,
		`idle server, /health and / send no span (got ${describe(idleSpans)})`,
	);

	const user = await signUp(backend.base);
	const entryId = ulid();
	const markerHeaders = {
		"content-type": "application/json",
		origin: APP_ORIGIN,
		cookie: `${user.cookie}; probe=${MARKERS.cookie}`,
		"x-team-id": user.teamId,
		"x-api-key": MARKERS.apiKey,
		"x-tbus-event": MARKERS.tbus,
		"x-device-id": `native-${MARKERS.device}`,
		"x-forwarded-for": "203.0.113.77",
	};

	// The main request: a team-scoped write and read, with every marker.
	const created = await fetch(
		`${backend.base}/api/user-app/journalEntries/create?probe=${MARKERS.query}`,
		{
			method: "POST",
			headers: markerHeaders,
			body: json({ id: entryId, content: `${MARKERS.body} entry`, prompt: null, promptId: null }),
		},
	);
	check(created.ok, `journalEntries.create answered ${created.status}`);

	// A path holding a ULID and an Authorization bearer.
	const ulidPathId = ulid();
	await fetch(`${backend.base}/api/user-app/journalEntries/${ulidPathId}?probe=${MARKERS.query}`, {
		headers: { ...markerHeaders, authorization: `Bearer ${MARKERS.authorization}` },
	});

	// A request continuing a browser trace (Sentry's headers only).
	const parentTraceId = randomBytes(16).toString("hex");
	const parentSpanId = randomBytes(8).toString("hex");
	await fetch(`${backend.base}/api/user-app/journalEntries/getAll`, {
		method: "POST",
		headers: {
			...markerHeaders,
			"sentry-trace": `${parentTraceId}-${parentSpanId}-1`,
			baggage: `sentry-trace_id=${parentTraceId},sentry-sample_rate=1,sentry-sampled=true,sentry-public_key=public`,
		},
		body: json(null),
	});

	// A request continuing a W3C trace (traceparent only, no Sentry headers).
	const w3cTraceId = randomBytes(16).toString("hex");
	await fetch(`${backend.base}/api/user-app/journalEntries/getAll`, {
		method: "POST",
		headers: {
			...markerHeaders,
			traceparent: `00-${w3cTraceId}-${randomBytes(8).toString("hex")}-01`,
		},
		body: json(null),
	});

	// An error thrown in a procedure: Postgres refuses a NUL byte in text.
	const failed = await fetch(
		`${backend.base}/api/user-app/journalEntries/create?probe=${MARKERS.query}`,
		{
			method: "POST",
			headers: markerHeaders,
			body: json({ id: ulid(), content: `${MARKERS.body}\u0000`, prompt: null, promptId: null }),
		},
	);
	check(failed.status >= 500, `the failing create answered ${failed.status}`);

	await waitFor(() => events(capture.envelopes).length > 0, 10_000);
	await backend.stop();
	const shutdownOutput = backend.output();

	const spans = otlpSpans(capture.otlp);
	check(capture.otlp.length > 0, `the server exported spans over OTLP (${capture.otlp.length} requests)`);
	check(spans.length > 0, `the server sent spans (${spans.length})`);
	check(
		capture.otlp.every((entry) => !entry.error),
		`every OTLP body parsed as OTLP JSON${capture.otlp.find((e) => e.error)?.error ?? ""}`,
	);
	check(
		capture.otlp.every((entry) => /sentry_key=public/.test(String(entry.headers["x-sentry-auth"]))),
		"every OTLP request carries Sentry's auth header (from the DSN)",
	);
	check(capture.envelopes.length > 0, `the server sent envelopes (${capture.envelopes.length})`);
	const sentTwice = envelopeSpans(capture.envelopes);
	check(
		sentTwice.length === 0,
		`no span or transaction reaches Sentry's envelope endpoint (got ${
			sentTwice
				.flatMap((item) => item.json?.items?.map((span) => span.name) ?? [item.json?.transaction])
				.join(", ") || "none"
		})`,
	);

	// Release, environment and service.
	check(Boolean(release), `the boot line names the release (${release})`);
	check(
		spans.every((s) => attr(s, "sentry.release") === release),
		`every span carries sentry.release (${spans.filter((s) => attr(s, "sentry.release") !== release).length} without)`,
	);
	check(
		spans.every((s) => s.resource["deployment.environment"] === "test"),
		"the resource carries deployment.environment",
	);
	check(
		spans.every((s) => s.resource["service.name"] === "connected-repo-backend"),
		"the resource carries service.name",
	);

	// One trace, nested HTTP → oRPC → Postgres.
	const createServerSpan = spans.find(
		(s) => isServer(s) && urlPath(s).includes("journalEntries/create") && statusCode(s) < 400,
	);
	check(Boolean(createServerSpan), "the create request has a server span");
	if (createServerSpan) {
		check(
			attr(createServerSpan, "http.route") === "/api/user-app/journalEntries/create",
			`the server span carries http.route (${attr(createServerSpan, "http.route")})`,
		);
		check(
			createServerSpan.name === "POST /api/user-app/journalEntries/create",
			`the server span is named by its route (${createServerSpan.name})`,
		);
		const inTrace = spans.filter((s) => s.trace_id === createServerSpan.trace_id);
		const byId = new Map(inTrace.map((s) => [s.span_id, s]));
		const descendsFrom = (span, ancestor) => {
			let current = span;
			for (let depth = 0; current && depth < 50; depth++) {
				if (current.parent_span_id === ancestor.span_id) return true;
				current = byId.get(current.parent_span_id);
			}
			return false;
		};
		// oRPC makes this span through @opentelemetry/api (trace.getTracer), the
		// way application code makes its own spans: it proves such a span lands
		// in the request's trace, under the server span.
		const orpcSpan = inTrace.find((s) => /orpc/i.test(s.scope) && /journalEntries/.test(s.name));
		check(Boolean(orpcSpan), `an oRPC procedure span is in the trace (${orpcSpan?.name ?? describe(inTrace)})`);
		check(
			Boolean(orpcSpan) && descendsFrom(orpcSpan, createServerSpan),
			"the oRPC span (made through @opentelemetry/api) sits under the server span",
		);
		const dbSpans = inTrace.filter((s) => isDb(s) && !isRedis(s));
		check(dbSpans.length > 0, `Postgres spans are in the trace (${dbSpans.length})`);
		check(
			dbSpans.length > 0 && Boolean(orpcSpan) && dbSpans.some((s) => descendsFrom(s, orpcSpan)),
			"Postgres spans sit under the oRPC span",
		);
		const withSql = dbSpans.filter((s) => typeof attr(s, "db.query.text") === "string");
		check(
			withSql.length > 0 && withSql.every((s) => attr(s, "db.statement") === attr(s, "db.query.text")),
			`Postgres spans carry db.statement, a copy of db.query.text (${withSql.length})`,
		);
		check(
			withSql.some((s) => /\$1/.test(String(attr(s, "db.statement")))),
			"the SQL keeps its $n placeholders",
		);
	}
	check(
		spans.every((s) => !isServer(s) || attr(s, "http.route") !== undefined),
		"every server span carries http.route",
	);
	check(
		!spans.some((s) => isDb(s) && !s.parent_span_id),
		`no database or Redis span starts a trace (${describe(spans.filter((s) => isDb(s) && !s.parent_span_id))})`,
	);

	// Trace continuation.
	check(
		spans.some((s) => s.trace_id === parentTraceId && isServer(s)),
		"a request with sentry-trace and baggage continues that trace",
	);
	check(
		spans.some((s) => s.trace_id === w3cTraceId && isServer(s)),
		"a request with only a W3C traceparent continues that trace",
	);

	// URL shapes.
	const everything = [
		...capture.envelopes.map((envelope) => envelope.raw),
		...capture.otlp.map((entry) => entry.raw),
	].join("\n");
	check(!everything.includes(ulidPathId), "the ULID path segment never appears");
	check(
		spans.some((s) => urlPath(s).includes("/journalEntries/:id")),
		"the ULID path segment arrives as :id",
	);
	check(
		spans.some((s) => s.name === "GET /api/user-app/journalEntries/:id"),
		"a server span with an id in its path is named with :id",
	);

	// Nothing sent with the requests leaves the process.
	for (const [name, marker] of Object.entries(MARKERS)) {
		check(!everything.includes(marker), `the ${name} marker appears in no span or envelope`);
	}
	check(!everything.includes("203.0.113.77"), "the forwarded client IP appears in no span or envelope");
	check(!/"ip_address"/.test(everything), "no ip_address field in any envelope");
	check(
		!spans.some((s) => attr(s, "client.address") !== undefined || attr(s, "network.peer.address") !== undefined),
		"no span names the client address",
	);
	const redisSpans = spans.filter(isRedis);
	check(redisSpans.length > 0, `Redis spans are exported (${redisSpans.length})`);
	check(
		redisSpans.every((s) => !/\s/.test(String(attr(s, "db.query.text") ?? attr(s, "db.statement") ?? ""))),
		"Redis spans carry the command only, never its arguments",
	);
	check(!everything.includes(entryId), "no bound SQL value (the new entry's id) appears");
	check(!everything.includes(user.cookie.split("=")[1] ?? "-"), "the session cookie value appears in no span or envelope");
	check(!everything.includes(user.email), "the sign-up email address appears in no span or envelope");
	check(!everything.includes(user.password), "the sign-up password appears in no span or envelope");

	// The error event.
	const errorEvents = events(capture.envelopes).filter((item) => item.json.exception);
	check(errorEvents.length > 0, `an error event arrived (${errorEvents.length})`);
	const failedServerSpan = spans.find(
		(s) => isServer(s) && urlPath(s).includes("journalEntries/create") && statusCode(s) >= 500,
	);
	const errorEvent = errorEvents[0]?.json;
	check(
		Boolean(errorEvent) &&
			Boolean(failedServerSpan) &&
			errorEvent.contexts?.trace?.trace_id === failedServerSpan.trace_id,
		`the error event belongs to the failing request's trace (${errorEvent?.contexts?.trace?.trace_id} vs ${failedServerSpan?.trace_id})`,
	);
	check(
		/\/api\/user-app\/journalEntries\/create$/.test(String(errorEvent?.request?.url)),
		`the error event carries the URL without its query string (${errorEvent?.request?.url ?? "no url"})`,
	);
	check(!errorEvent?.user?.ip_address, "the error event names no IP address");

	// Trace-lifecycle profiling.
	check(!/profil/i.test(shutdownOutput.replace(/SENTRY_PROFILES/g, "")), "no profiler warning in the output");
	const chunks = profileChunks(capture.envelopes);
	check(chunks.length > 0, `profile chunks arrived with SENTRY_PROFILES_SAMPLE_RATE=1 (${chunks.length})`);
	const profilerIds = new Set(chunks.map((chunk) => chunk.json.profiler_id));
	const profiledServerSpans = spans.filter(
		(s) => isServer(s) && profilerIds.has(attr(s, "sentry.profiler_id")),
	);
	check(
		profiledServerSpans.length > 0,
		`server spans carry the chunks' profiler id as sentry.profiler_id (${profiledServerSpans.length})`,
	);
	check(
		spans.every((s) => !attr(s, "sentry.profiler_id") || !s.parent_span_id || isServer(s)),
		"only segment spans carry sentry.profiler_id",
	);
	const sampleTimes = chunks.flatMap((chunk) =>
		(chunk.json.profile?.samples ?? []).map((sample) => Number(sample.timestamp)),
	);
	const profiledRequest = profiledServerSpans.find((s) =>
		sampleTimes.some((time) => time >= s.start - 0.05 && time <= s.end + 0.05),
	);
	check(
		Boolean(profiledRequest),
		`profile samples fall inside a traced request (${profiledRequest?.name ?? "none"})`,
	);
	// Trace lifecycle, not the whole process: the profiler runs only while a
	// sampled span does (the idle seconds at boot hold none).
	const untraced = sampleTimes.filter(
		(time) => !spans.some((s) => time >= s.start - 0.05 && time <= s.end + 0.05),
	);
	check(
		sampleTimes.length > 0 && untraced.length === 0,
		`every profile sample falls inside a span (${untraced.length} of ${sampleTimes.length} outside)`,
	);

	// Outbound requests: traceparent next to sentry-trace; OTLP_TRACES_URL.
	console.log("Outbound request from the built tracing setup:");
	await checkOutboundPropagation(dsn, capture);

	// 2. With a DSN, profiling unset: no profile.
	console.log("Backend with a DSN, profiling unset:");
	const envelopesBefore = capture.envelopes.length;
	const otlpBefore = capture.otlp.length;
	const plain = await startBackend({ SENTRY_DSN: dsn });
	await fetch(`${plain.base}/api/user-app/journalEntries/getAll`, {
		method: "POST",
		headers: { "content-type": "application/json", origin: APP_ORIGIN, cookie: user.cookie, "x-team-id": user.teamId },
		body: json(null),
	});
	await plain.stop();
	const plainSpans = otlpSpans(capture.otlp.slice(otlpBefore));
	check(plainSpans.length > 0, "spans still arrive");
	check(!plainSpans.some((s) => attr(s, "sentry.profiler_id")), "no span names a profiler");
	check(
		profileChunks(capture.envelopes.slice(envelopesBefore)).length === 0,
		"no profile chunk without SENTRY_PROFILES_SAMPLE_RATE",
	);

	// 3. Without a DSN.
	console.log("Backend without a DSN:");
	const quietEnvelopes = capture.envelopes.length;
	const quietOtlp = capture.otlp.length;
	const quiet = await startBackend({ SENTRY_DSN: "" });
	check(quiet.output().includes("Sentry: off (SENTRY_DSN is empty)"), "boot line says Sentry: off");
	check(quiet.output().includes("Traces: off"), "boot line says Traces: off");
	await fetch(`${quiet.base}/api/user-app/journalEntries/getAll`, {
		method: "POST",
		headers: { "content-type": "application/json", origin: APP_ORIGIN, cookie: user.cookie, "x-team-id": user.teamId },
		body: json(null),
	});
	await quiet.stop();
	check(
		capture.envelopes.length === quietEnvelopes && capture.otlp.length === quietOtlp,
		"nothing is posted without a DSN",
	);

	capture.server.close();
	if (failures.length > 0) {
		console.error(`\n${failures.length} check(s) failed.`);
		process.exit(1);
	}
	console.log("\nSentry capture check passed.");
};

/**
 * Loads the built tracing setup in a child process with OTLP_TRACES_URL set
 * and makes one outbound request inside a span to the stand-in server, which
 * records the headers and the spans.
 */
const checkOutboundPropagation = async (dsn, capture) => {
	const script = `
		const { closeTracing } = require("./dist/otel.sdk");
		const Sentry = require("@sentry/node");
		const { trace } = require("@opentelemetry/api");
		const http = require("node:http");
		trace.getTracer("capture-check").startActiveSpan("outbound check", (span) => new Promise((resolve) => {
			http.get(process.env.OUTBOUND_URL, (res) => { res.resume(); res.on("end", resolve); });
		}).then(() => span.end()))
			.then(() => closeTracing())
			.then(() => Sentry.close(2000))
			.then(() => process.exit(0));
	`;
	const child = spawn(process.execPath, ["-e", script], {
		cwd: backendDir,
		env: {
			...process.env,
			NODE_ENV: "test",
			SENTRY_DSN: dsn,
			SENTRY_TRACES_SAMPLE_RATE: "1",
			OTLP_TRACES_URL: `http://127.0.0.1:${capture.port}/collector/v1/traces`,
			OUTBOUND_URL: `http://127.0.0.1:${capture.port}/outbound`,
		},
		stdio: ["ignore", "pipe", "pipe"],
	});
	let output = "";
	child.stdout.on("data", (chunk) => {
		output += chunk;
	});
	child.stderr.on("data", (chunk) => {
		output += chunk;
	});
	const code = await new Promise((resolve) => child.on("exit", resolve));
	check(code === 0, `the outbound check ran (exit ${code})${code === 0 ? "" : `\n${output}`}`);
	check(output.includes("Traces: OTLP to OTLP_TRACES_URL"), "boot line says traces go to OTLP_TRACES_URL");
	const request = capture.outbound.find((entry) => entry.url === "/outbound");
	check(Boolean(request?.headers["sentry-trace"]), "the outbound request carries sentry-trace");
	check(
		String(request?.headers.traceparent ?? "").split("-")[1] ===
			String(request?.headers["sentry-trace"] ?? "").split("-")[0],
		"traceparent and sentry-trace name the same trace (the @opentelemetry/api span's)",
	);
	check(
		/^00-[0-9a-f]{32}-[0-9a-f]{16}-0[01]$/.test(String(request?.headers.traceparent ?? "")),
		`the outbound request carries W3C traceparent (${request?.headers.traceparent ?? "none"})`,
	);
	const collected = capture.otlp.filter((entry) => entry.url?.startsWith("/collector/"));
	const outboundSpans = otlpSpans(collected);
	check(
		outboundSpans.some((s) => s.name === "outbound check") && outboundSpans.some((s) => s.kind === 3),
		`with OTLP_TRACES_URL the spans go there (${describe(outboundSpans)})`,
	);
	check(
		collected.every((entry) => /sentry_key=public/.test(String(entry.headers["x-sentry-auth"]))),
		"the OTLP_TRACES_URL requests carry the DSN's auth header",
	);
};

main().catch((error) => {
	console.error(error);
	process.exit(1);
});
