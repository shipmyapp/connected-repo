import { type Attributes, type Context, type Link, type SpanKind, trace } from "@opentelemetry/api";
import {
	ParentBasedSampler,
	type Sampler,
	SamplingDecision,
	type SamplingResult,
	TraceIdRatioBasedSampler,
} from "@opentelemetry/sdk-trace";

/**
 * Requests that arrive constantly and say nothing on their own: health
 * checks (Docker/Dokploy probe every few seconds), the root and the Sentry
 * tunnel. Never traced, so they do not eat the span quota.
 */
const UNTRACED_PATHS = [/^\/health\b/, /^\/?$/, /^\/\?/, /^\/api\/sentry-tunnel\b/];

export const isUntracedPath = (urlPath: string): boolean =>
	UNTRACED_PATHS.some((pattern) => pattern.test(urlPath));

const isUntraced = (attributes: Attributes): boolean => {
	const urlPath = attributes["url.path"] ?? attributes["http.target"];
	return typeof urlPath === "string" && isUntracedPath(urlPath);
};

/** A span describing a database or Redis call (its attributes at start). */
const isDatabaseWork = (attributes: Attributes): boolean =>
	attributes["db.system"] !== undefined ||
	attributes["db.system.name"] !== undefined ||
	attributes["db.operation.name"] !== undefined;

/**
 * Which spans are recorded and exported:
 *   1. an untraced path never is, even under a sampled caller;
 *   2. database or Redis work that no request started (the pg-tbus poller,
 *      crons, the Redis health ping) starts no trace;
 *   3. a caller's decision (the browser's `traceparent` or `sentry-trace`) is kept;
 *   4. a new trace is sampled at `rate`.
 */
export function traceSampler(rate: number): Sampler {
	const parentBased = new ParentBasedSampler({ root: new TraceIdRatioBasedSampler(rate) });
	return {
		shouldSample(
			context: Context,
			traceId: string,
			spanName: string,
			spanKind: SpanKind,
			attributes: Attributes,
			links: Link[],
		): SamplingResult {
			if (isUntraced(attributes)) return { decision: SamplingDecision.NOT_RECORD };
			if (!trace.getSpanContext(context) && isDatabaseWork(attributes)) {
				return { decision: SamplingDecision.NOT_RECORD };
			}
			return parentBased.shouldSample(context, traceId, spanName, spanKind, attributes, links);
		},
		toString: () => `TemplateSampler{${parentBased.toString()}}`,
	};
}
