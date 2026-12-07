import { isMainThread, threadId } from "node:worker_threads";
import { type Context, trace } from "@opentelemetry/api";
import type { Span, SpanProcessor } from "@opentelemetry/sdk-trace";
import * as Sentry from "@sentry/node";

/** The id the profiler gives its session (`nodeProfilingIntegration` puts it in the global scope). */
const profilerId = (): string | undefined => {
	const id = Sentry.getGlobalScope().getScopeData().contexts.profile?.profiler_id;
	return typeof id === "string" && id ? id : undefined;
};

/**
 * Ties our OpenTelemetry spans to Sentry without Sentry sending them.
 *
 * - Every span gets `sentry.release`: Sentry's OTLP intake reads the release
 *   only from a span attribute (not `service.version`, not the resource).
 * - Trace-lifecycle profiling. `nodeProfilingIntegration` with
 *   `profileLifecycle: "trace"` starts the profiler on the client's
 *   `spanStart` hook for a sampled span and stops it on `spanEnd` once no
 *   sampled span is left; it reads nothing of the span but its context. Sentry
 *   fires those hooks for its own spans only, and with OpenTelemetry owning
 *   tracing there are none, so this processor fires them for ours. Nothing
 *   is sent by them: Sentry sends spans on `afterSpanEnd`, which is never
 *   fired, and makes no spans of its own (`tracesSampleRate` stays unset).
 * - A segment span (the first span of this process in a trace: the server
 *   span of a request) gets `sentry.profiler_id`, `thread.id` and
 *   `thread.name`, the attributes Sentry's own segment spans carry: Sentry
 *   finds a span's profile by the profiler id, the thread and the span's time.
 */
export function sentrySpanProcessor(options: { release: string | undefined }): SpanProcessor {
	const started = new Map<string, Span>();
	return {
		onStart(span: Span, parentContext: Context): void {
			if (options.release) span.setAttribute("sentry.release", options.release);
			const parent = trace.getSpanContext(parentContext);
			const id = profilerId();
			if (id && (!parent || parent.isRemote)) {
				span.setAttributes({
					"sentry.profiler_id": id,
					"thread.id": String(threadId),
					"thread.name": isMainThread ? "main" : "worker",
				});
			}
			const client = Sentry.getClient();
			if (!client) return;
			started.set(span.spanContext().spanId, span);
			client.emit("spanStart", span);
		},
		onEnd(ended): void {
			const { spanId } = ended.spanContext();
			const span = started.get(spanId);
			if (!span) return;
			started.delete(spanId);
			Sentry.getClient()?.emit("spanEnd", span);
		},
		forceFlush: () => Promise.resolve(),
		shutdown: () => Promise.resolve(),
	};
}
