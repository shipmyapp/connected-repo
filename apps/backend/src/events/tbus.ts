import { env } from "@backend/configs/env.config";
import { dbSsl } from "@backend/db/config.db";
import { surviveClosedConnections } from "@backend/db/pool_errors.db";
import { API_QUEUE } from "@backend/events/queue_names";
import { Pool } from "pg";
import createTBus from "pg-tbus";

/**
 * The bus's own connections. pg-tbus would build this pool itself (the same
 * settings, three connections) but listens for no errors on it.
 */
const pool = surviveClosedConnections(
	new Pool({
		host: env.DB_HOST,
		port: Number(env.DB_PORT),
		user: env.DB_USER,
		password: env.DB_PASSWORD,
		database: env.DB_NAME,
		ssl: dbSsl,
		max: 3,
	}),
);

/** Named by a constant, never by OTEL_SERVICE_NAME (queue_names.ts). */
export const tbus = createTBus(API_QUEUE, {
	db: pool,
	schema: "tbus",
	worker: {
		// Each worker slot holds a pg connection from this bus's pool. Tight
		// concurrency leaves more headroom for HTTP request handling.
		// Tune via PG_TBUS_CONCURRENCY (default 3).
		concurrency: env.PG_TBUS_CONCURRENCY,
		intervalInMs: 1000,
	},
});

/** Stops the workers, then closes the pool: pg-tbus ends only a pool it made. */
export const stopTbus = async () => {
	await tbus.stop();
	await pool.end();
};
