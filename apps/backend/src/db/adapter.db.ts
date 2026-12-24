import { logger } from "@backend/utils/logger.utils";
import type { Pool } from "pg";
import { AdapterClass } from "pqb/internal";
import { NodePostgresAdapter, type NodePostgresAdapterOptions } from "pqb/node-postgres";

/**
 * Orchid's node-postgres adapter, on a pool that survives the database closing
 * a connection. Postgres (or a proxy before it) ends one unused for its idle
 * limit (`idle_session_timeout`), and the pool keeps its `min` open past any
 * idle time (config.db.ts). node-postgres emits the end as an `error` event,
 * on the pool for an idle connection and on the client for one in use between
 * two queries; with no listener, Node throws it and the process shuts down.
 * The pool has already dropped the connection by then and opens another for
 * the next query.
 *
 * pg-tbus's own pool has no listener: it polls every second and closes the rest
 * after 10 s, so only an idle limit under 10 s reaches it.
 */
export const createDbAdapter = (config: NodePostgresAdapterOptions) =>
	new AdapterClass({
		driverAdapter: {
			...NodePostgresAdapter,
			configure: (options) => {
				const pool: Pool = NodePostgresAdapter.configure(options);
				pool.on("error", (error) => {
					// The message alone: pg hangs the whole client, its settings included, on the error.
					logger.info({ reason: error.message }, "The database closed an idle connection");
				});
				pool.on("connect", (client) => {
					// The transaction it was in fails on its next query; that is where it is reported.
					client.on("error", () => undefined);
				});
				return pool;
			},
		},
		config,
	});
