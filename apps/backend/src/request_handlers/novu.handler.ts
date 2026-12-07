import { env, isDev } from "@backend/configs/env.config";
import { novuWorkflows } from "@backend/novu/workflows";
import { logger } from "@backend/utils/logger.utils";
import { Client, NovuRequestHandler } from "@novu/framework";
import type { NodeHttpRequest, NodeHttpResponse } from "@orpc/standard-server-node";

/** Where the bridge is served (root ADR-059); the frontend's nginx proxies all of `/api/`. */
export const NOVU_BRIDGE_PATH = "/api/novu";

// Bridge requests carry a step's inputs, small by design: 1 MiB bounds a
// stream that would otherwise be buffered whole before parsing. The framework
// takes a body it could not read as empty, so its signature check refuses it.
const MAX_BODY_BYTES = 1_048_576;

const readBody = async (req: NodeHttpRequest): Promise<unknown> => {
	const chunks: Buffer[] = [];
	let total = 0;
	for await (const chunk of req) {
		const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
		total += buf.length;
		if (total > MAX_BODY_BYTES) throw new Error("Novu bridge body exceeds 1 MiB");
		chunks.push(buf);
	}
	if (chunks.length === 0) return undefined;
	const raw = Buffer.concat(chunks).toString("utf-8");
	try {
		return JSON.parse(raw);
	} catch {
		return raw;
	}
};

type NodeHandler = (req: NodeHttpRequest, res: NodeHttpResponse) => Promise<void>;

/**
 * The `@novu/framework` bridge over Node's own HTTP (the framework ships
 * adapters for Express, Next and others, none for raw Node). Novu calls it to
 * discover the workflows (`action=discover`) when it syncs, to preview a step
 * in the dashboard, and to run each step of a triggered workflow (`execute`),
 * so it must stay reachable from Novu while the app runs.
 *
 * Every action but the health check must carry `novu-signature`
 * (`t=<ms>,v1=<HMAC-SHA256(secretKey, "<t>.<JSON body>")>`, five minutes of
 * clock skew at most): only the Novu environment holding the same secret key
 * can read or run the workflows. Strict everywhere but local development.
 */
export const createNovuBridgeHandler = (input: {
	secretKey: string;
	apiUrl?: string;
	strictAuthentication: boolean;
}): NodeHandler => {
	// A real Client: the request handler calls its methods (addWorkflows, …).
	const client = new Client({
		secretKey: input.secretKey,
		apiUrl: input.apiUrl,
		strictAuthentication: input.strictAuthentication,
	});
	const requestHandler = new NovuRequestHandler({
		frameworkName: "node-http",
		workflows: novuWorkflows,
		client,
		handler: (req: NodeHttpRequest, res: NodeHttpResponse) => {
			let bodyPromise: Promise<unknown> | null = null;
			return {
				body: () => {
					bodyPromise ??= readBody(req);
					return bodyPromise;
				},
				headers: (key: string) => {
					const value = req.headers[key.toLowerCase()];
					return Array.isArray(value) ? value[0] : value;
				},
				method: () => req.method || "GET",
				url: () => new URL(req.url || "/", "http://bridge.local"),
				queryString: (key: string, url: URL) => url.searchParams.get(key),
				transformResponse: ({ body, headers, status }) => {
					for (const [name, value] of Object.entries(headers)) res.setHeader(name, value);
					res.statusCode = status;
					res.end(body);
				},
			};
		},
	});
	return requestHandler.createHandler();
};

const writeJson = (res: NodeHttpResponse, status: number, body: Record<string, string>) => {
	if (res.writableEnded) return;
	res.statusCode = status;
	res.setHeader("Content-Type", "application/json");
	res.end(JSON.stringify(body));
};

/**
 * Without `NOVU_SECRET_KEY` (CI, development without Novu) the bridge answers
 * 503: the framework's Client refuses to be built without a key.
 */
const bridge: NodeHandler | null = env.NOVU_SECRET_KEY
	? createNovuBridgeHandler({
			secretKey: env.NOVU_SECRET_KEY,
			apiUrl: env.NOVU_API_URL,
			strictAuthentication: !isDev,
		})
	: null;

export const novuHandler = {
	handle: async (req: NodeHttpRequest, res: NodeHttpResponse, handler = bridge) => {
		if (!handler) return writeJson(res, 503, { error: "Novu bridge disabled" });
		try {
			await handler(req, res);
		} catch (err) {
			logger.error({ err }, "Novu bridge failed");
			writeJson(res, 500, { error: "Novu bridge error" });
		}
	},
};
