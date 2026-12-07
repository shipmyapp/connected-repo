import { scrubAttributes } from "@backend/utils/scrub_span_exporter.utils";
import { sentrySpanProcessor } from "@backend/utils/sentry_span_processor.utils";
import { sentryTracePropagator } from "@backend/utils/sentry_trace_propagator.utils";
import { traceSampler } from "@backend/utils/trace_sampler.utils";
import {
	type Context,
	defaultTextMapGetter,
	defaultTextMapSetter,
	ROOT_CONTEXT,
	SpanKind,
	TraceFlags,
	trace,
} from "@opentelemetry/api";
import {
	InMemorySpanExporter,
	SamplingDecision,
	SimpleSpanProcessor,
	TracerProvider,
} from "@opentelemetry/sdk-trace";
import * as Sentry from "@sentry/node";
import { afterAll, describe, expect, it } from "vitest";

const TRACE_ID = "0af7651916cd43dd8448eb211c80319c";
const SPAN_ID = "b7ad6b7169203331";

const remoteParent = (sampled: boolean): Context =>
	trace.setSpanContext(ROOT_CONTEXT, {
		traceId: TRACE_ID,
		spanId: SPAN_ID,
		traceFlags: sampled ? TraceFlags.SAMPLED : TraceFlags.NONE,
		isRemote: true,
	});

// What a span may carry when it leaves for Sentry or another collector.
describe("span attributes leaving the process", () => {
	it("keep the SQL (also as db.statement) but never its bound values or who asked", () => {
		const kept = scrubAttributes({
			"db.system.name": "postgresql",
			"db.query.text": "select * from users where email = $1",
			"db.postgresql.values": ["anil@example.com"],
			"db.statement.parameters": "anil@example.com",
			"db.query.parameter.0": "anil@example.com",
			values: ["anil@example.com"],
			"client.address": "203.0.113.9",
			"network.peer.address": "203.0.113.9",
			"net.peer.ip": "203.0.113.9",
		});
		expect(kept).toEqual({
			"db.system.name": "postgresql",
			"db.query.text": "select * from users where email = $1",
			"db.statement": "select * from users where email = $1",
		});
	});

	it("give a Redis span its command only", () => {
		expect(
			scrubAttributes({ "db.system.name": "redis", "db.query.text": "eval script 1 rl:user:01H" }),
		).toEqual({ "db.system.name": "redis", "db.query.text": "eval", "db.statement": "eval" });
	});

	it("collapse ids to :id and drop query strings; a server span gets http.route", () => {
		const id = "01HZX3K5V7W9Y1A3C5E7G9J1M3";
		const kept = scrubAttributes(
			{
				"url.full": `https://api.example.com/api/x/${id}?token=secret`,
				"url.path": `/api/x/${id}`,
				"url.query": "token=secret",
				"http.target": `/api/x/${id}?token=secret`,
			},
			SpanKind.SERVER,
		);
		expect(kept).toEqual({
			"url.full": "https://api.example.com/api/x/:id",
			"url.path": "/api/x/:id",
			"http.target": "/api/x/:id",
			"http.route": "/api/x/:id",
		});
	});
});

describe("which spans are traced", () => {
	const sample = (attributes: Record<string, string>, rate: number, context = ROOT_CONTEXT) =>
		traceSampler(rate).shouldSample(context, TRACE_ID, "GET", SpanKind.SERVER, attributes, [])
			.decision;

	it("never traces health checks, the root or the Sentry tunnel, even under a sampled parent", () => {
		expect(sample({ "url.path": "/health" }, 1)).toBe(SamplingDecision.NOT_RECORD);
		expect(sample({ "url.path": "/" }, 1)).toBe(SamplingDecision.NOT_RECORD);
		expect(sample({ "url.path": "/api/sentry-tunnel" }, 1, remoteParent(true))).toBe(
			SamplingDecision.NOT_RECORD,
		);
	});

	it("starts no trace for database or Redis work outside a request", () => {
		expect(sample({ "db.system.name": "postgresql" }, 1)).toBe(SamplingDecision.NOT_RECORD);
		expect(sample({ "db.system": "redis" }, 1)).toBe(SamplingDecision.NOT_RECORD);
		expect(sample({ "db.system.name": "postgresql" }, 0, remoteParent(true))).toBe(
			SamplingDecision.RECORD_AND_SAMPLED,
		);
	});

	it("follows the caller's decision, else samples at the rate", () => {
		expect(sample({ "url.path": "/api/x" }, 0, remoteParent(true))).toBe(
			SamplingDecision.RECORD_AND_SAMPLED,
		);
		expect(sample({ "url.path": "/api/x" }, 1, remoteParent(false))).toBe(
			SamplingDecision.NOT_RECORD,
		);
		expect(sample({ "url.path": "/api/x" }, 1)).toBe(SamplingDecision.RECORD_AND_SAMPLED);
		expect(sample({ "url.path": "/api/x" }, 0)).toBe(SamplingDecision.NOT_RECORD);
	});
});

describe("sentry-trace beside traceparent", () => {
	const extract = (headers: Record<string, string>, context = ROOT_CONTEXT) =>
		trace.getSpanContext(sentryTracePropagator.extract(context, headers, defaultTextMapGetter));

	it("continues a trace that arrives with sentry-trace only", () => {
		expect(extract({ "sentry-trace": `${TRACE_ID}-${SPAN_ID}-1` })).toMatchObject({
			traceId: TRACE_ID,
			spanId: SPAN_ID,
			isRemote: true,
			traceFlags: TraceFlags.SAMPLED,
		});
		expect(extract({ "sentry-trace": `${TRACE_ID}-${SPAN_ID}` })).toBeUndefined();
		expect(extract({ "sentry-trace": "nonsense" })).toBeUndefined();
	});

	it("leaves a context that traceparent already set", () => {
		const other = "1".repeat(32);
		const fromTraceparent = remoteParent(true);
		expect(extract({ "sentry-trace": `${other}-${SPAN_ID}-1` }, fromTraceparent)?.traceId).toBe(
			TRACE_ID,
		);
	});

	it("writes the active span as sentry-trace", () => {
		const carrier: Record<string, string> = {};
		sentryTracePropagator.inject(remoteParent(false), carrier, defaultTextMapSetter);
		expect(carrier).toEqual({ "sentry-trace": `${TRACE_ID}-${SPAN_ID}-0` });
	});
});

describe("Sentry's span hooks for our spans", () => {
	const client = Sentry.getClient() ?? Sentry.init({ enabled: false, defaultIntegrations: false });
	Sentry.getGlobalScope().setContext("profile", { profiler_id: "profiler-1" });
	afterAll(() => {
		Sentry.getGlobalScope().setContext("profile", null);
	});

	it("fires spanStart and spanEnd (what trace-lifecycle profiling listens to) and stamps the release", () => {
		const seen: string[] = [];
		const offStart = client?.on("spanStart", (span) => {
			seen.push(`start ${span.spanContext().spanId}`);
		});
		const offEnd = client?.on("spanEnd", (span) => {
			seen.push(`end ${span.spanContext().spanId}`);
		});
		const exported = new InMemorySpanExporter();
		const tracer = new TracerProvider({
			spanProcessors: [
				sentrySpanProcessor({ release: "backend@abc" }),
				new SimpleSpanProcessor({ exporter: exported }),
			],
		}).getTracer("test");

		const root = tracer.startSpan("GET /x", { kind: SpanKind.SERVER }, ROOT_CONTEXT);
		const child = tracer.startSpan("db", {}, trace.setSpan(ROOT_CONTEXT, root));
		child.end();
		root.end();
		offStart?.();
		offEnd?.();

		const rootId = root.spanContext().spanId;
		const childId = child.spanContext().spanId;
		expect(seen).toEqual([
			`start ${rootId}`,
			`start ${childId}`,
			`end ${childId}`,
			`end ${rootId}`,
		]);
		const attributesOf = (spanId: string) =>
			exported.getFinishedSpans().find((span) => span.spanContext().spanId === spanId)?.attributes;
		expect(attributesOf(rootId)).toMatchObject({
			"sentry.release": "backend@abc",
			"sentry.profiler_id": "profiler-1",
			"thread.name": "main",
		});
		expect(attributesOf(childId)?.["sentry.release"]).toBe("backend@abc");
		expect(attributesOf(childId)?.["sentry.profiler_id"]).toBeUndefined();
	});
});
