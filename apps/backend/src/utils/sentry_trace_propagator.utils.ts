import {
	type Context,
	isSpanContextValid,
	type TextMapGetter,
	type TextMapPropagator,
	type TextMapSetter,
	TraceFlags,
	trace,
} from "@opentelemetry/api";
import { isTracingSuppressed } from "@opentelemetry/core";

const SENTRY_TRACE = "sentry-trace";
const SENTRY_TRACE_VALUE = /^([0-9a-f]{32})-([0-9a-f]{16})-([01])$/;

/**
 * Sentry's `sentry-trace` header beside W3C `traceparent`: written on every
 * outbound request (a service instrumented with a Sentry SDK continues our
 * trace) and read on an inbound one that brings no `traceparent` (a Sentry
 * SDK that does not send it). Placed after the W3C propagator, so
 * `traceparent` wins when both arrive. A header without a sampling flag is
 * ignored: OpenTelemetry has no "decide later".
 */
export const sentryTracePropagator: TextMapPropagator = {
	inject(context: Context, carrier: unknown, setter: TextMapSetter): void {
		const spanContext = trace.getSpanContext(context);
		if (!spanContext || !isSpanContextValid(spanContext) || isTracingSuppressed(context)) return;
		const sampled = (spanContext.traceFlags & TraceFlags.SAMPLED) === TraceFlags.SAMPLED;
		setter.set(
			carrier,
			SENTRY_TRACE,
			`${spanContext.traceId}-${spanContext.spanId}-${sampled ? "1" : "0"}`,
		);
	},
	extract(context: Context, carrier: unknown, getter: TextMapGetter): Context {
		if (trace.getSpanContext(context)) return context;
		const header = getter.get(carrier, SENTRY_TRACE);
		const value = Array.isArray(header) ? header[0] : header;
		const match = typeof value === "string" ? SENTRY_TRACE_VALUE.exec(value.trim()) : null;
		if (!match?.[1] || !match[2]) return context;
		return trace.setSpanContext(context, {
			traceId: match[1],
			spanId: match[2],
			isRemote: true,
			traceFlags: match[3] === "1" ? TraceFlags.SAMPLED : TraceFlags.NONE,
		});
	},
	fields: () => [SENTRY_TRACE],
};
