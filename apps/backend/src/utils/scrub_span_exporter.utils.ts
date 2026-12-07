import { normalizeUrl, normalizeUrlPath } from "@backend/utils/sentry_url_template";
import { type Attributes, SpanKind } from "@opentelemetry/api";
import type { ReadableSpan, SpanExporter } from "@opentelemetry/sdk-trace";

/** Span attributes that hold bound SQL parameter values (old and current names). */
const isSqlParameterAttribute = (key: string): boolean =>
	key === "db.statement.parameters" ||
	key === "db.sql.parameters" ||
	key === "db.postgresql.values" ||
	key === "values" ||
	key.startsWith("db.query.parameter");

/** Span attributes that hold a full URL, a path, or a query string. */
const FULL_URL_ATTRIBUTES = ["url.full", "http.url"];
const PATH_ATTRIBUTES = ["url.path", "http.target", "http.route"];
const QUERY_ATTRIBUTES = ["url.query", "http.query", "url.fragment", "http.fragment"];
/** Span attributes that hold the client's (or the proxy's) IP address. */
const ADDRESS_ATTRIBUTES = [
	"client.address",
	"http.client_ip",
	"network.peer.address",
	"net.peer.ip",
	"net.sock.peer.addr",
	"user.ip_address",
];

const routeShaped = (path: string): string => normalizeUrlPath(path).replace(/\?.*$/, "");

const isRedis = (attributes: Attributes): boolean =>
	attributes["db.system.name"] === "redis" || attributes["db.system"] === "redis";

/**
 * What a span may carry when it leaves the process, for Sentry or any other
 * collector:
 *   - no bound SQL value (pg's `enhancedDatabaseReporting` stays off too);
 *   - no client IP;
 *   - no query string or fragment; ids in URLs and paths collapse to `:id`;
 *   - a Redis command without its arguments (rate-limit keys name users);
 *   - the SQL and the route also under the names Sentry's UI reads
 *     (`db.statement`, `http.route`): the instrumentations write only the
 *     newer `db.query.text` and `url.path`. The SQL has `$n` placeholders.
 */
export function scrubAttributes(attributes: Attributes, kind?: SpanKind): Attributes {
	const kept: Attributes = {};
	for (const [key, value] of Object.entries(attributes)) {
		if (
			isSqlParameterAttribute(key) ||
			QUERY_ATTRIBUTES.includes(key) ||
			ADDRESS_ATTRIBUTES.includes(key)
		) {
			continue;
		}
		if (typeof value !== "string") kept[key] = value;
		else if (FULL_URL_ATTRIBUTES.includes(key)) kept[key] = normalizeUrl(value);
		else if (PATH_ATTRIBUTES.includes(key)) kept[key] = routeShaped(value);
		else kept[key] = value;
	}
	const queryText = kept["db.query.text"] ?? kept["db.statement"];
	if (typeof queryText === "string") {
		const statement = isRedis(kept) ? (queryText.trim().split(/\s+/)[0] ?? "") : queryText;
		if ("db.query.text" in kept) kept["db.query.text"] = statement;
		kept["db.statement"] = statement;
	}
	const urlPath = kept["url.path"];
	if (kind === SpanKind.SERVER && kept["http.route"] === undefined && typeof urlPath === "string") {
		kept["http.route"] = urlPath;
	}
	return kept;
}

function scrubSpan(span: ReadableSpan): ReadableSpan {
	return {
		name: routeShaped(span.name),
		kind: span.kind,
		spanContext: () => span.spanContext(),
		parentSpanContext: span.parentSpanContext,
		startTime: span.startTime,
		endTime: span.endTime,
		status: span.status,
		attributes: scrubAttributes(span.attributes, span.kind),
		links: span.links,
		events: span.events,
		duration: span.duration,
		ended: span.ended,
		resource: span.resource,
		instrumentationScope: span.instrumentationScope,
		droppedAttributesCount: span.droppedAttributesCount,
		droppedEventsCount: span.droppedEventsCount,
		droppedLinksCount: span.droppedLinksCount,
	};
}

/** Wraps an exporter so every span it sends has gone through `scrubAttributes` and has no id in its name. */
export function scrubbingExporter(inner: SpanExporter): SpanExporter {
	return {
		export: (spans, resultCallback) => inner.export(spans.map(scrubSpan), resultCallback),
		shutdown: () => inner.shutdown(),
		forceFlush: () => inner.forceFlush?.() ?? Promise.resolve(),
	};
}
