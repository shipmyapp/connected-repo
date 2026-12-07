import { isTest } from "@backend/configs/env.config";
import { lastAuthEmail } from "@backend/modules/auth/services/auth_email_outbox.auth.service";
import type { NodeHttpRequest, NodeHttpResponse } from "@orpc/standard-server-node";

const PATH = "/api/test/auth-emails";

/**
 * `GET /api/test/auth-emails?to=<address>[&kind=verify|reset]`: the newest
 * sign-in email this server was asked to send to that address, as
 * `{ kind, url }` (404 when none). For the browser tests, which follow a
 * confirmation or reset link without Novu. Served only under NODE_ENV=test;
 * everywhere else the path is never matched.
 */
export const testAuthOutboxHandler = {
	matches: (req: NodeHttpRequest): boolean =>
		isTest && req.method?.toUpperCase() === "GET" && (req.url ?? "").split("?")[0] === PATH,

	handle: (req: NodeHttpRequest, res: NodeHttpResponse): void => {
		const params = new URL(req.url ?? "/", "http://local").searchParams;
		const kind = params.get("kind");
		const sent = lastAuthEmail(
			params.get("to") ?? "",
			kind === "verify" || kind === "reset" ? kind : undefined,
		);
		res.statusCode = sent ? 200 : 404;
		res.setHeader("Content-Type", "application/json");
		res.end(JSON.stringify(sent ? { kind: sent.kind, url: sent.url } : { error: "No email" }));
	},
};
