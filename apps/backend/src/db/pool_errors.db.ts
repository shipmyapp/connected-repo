import { logger } from "@backend/utils/logger.utils";
import type { Pool } from "pg";

/**
 * Lets the process outlive a connection the database closes. Postgres (or a
 * proxy before it) ends one unused for its idle limit
 * (`idle_session_timeout`). node-postgres emits the end as an `error` event,
 * on the pool for an idle connection and on the client for one in use between
 * two queries; with no listener, Node throws it and the process shuts down.
 * The pool has already dropped the connection by then and opens another for
 * the next query. Every `pg` pool in the app goes through this.
 */
export const surviveClosedConnections = (pool: Pool) => {
	pool.on("error", (error) => {
		// The message alone: pg hangs the whole client, its settings included, on the error.
		logger.info({ reason: error.message }, "The database closed an idle connection");
	});
	pool.on("connect", (client) => {
		// The transaction it was in fails on its next query; that is where it is reported.
		client.on("error", () => undefined);
	});
	return pool;
};
