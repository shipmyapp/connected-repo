import { createDbAdapter } from "@backend/db/adapter.db";
import { dbConfig } from "@backend/db/config.db";
import { surviveClosedConnections } from "@backend/db/pool_errors.db";
import { Pool } from "pg";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";

/**
 * Postgres may close a connection nobody has used for a while
 * (`idle_session_timeout`, 57P05). node-postgres passes that on as an `error`
 * event; with no listener it is an uncaught exception, and the API shuts down.
 */
describe("a connection the database closes", () => {
	const uncaught: Error[] = [];
	const collect = (error: Error) => {
		uncaught.push(error);
	};
	// Its own pool: the tests' shared one holds a transaction open.
	const pool = createDbAdapter({ ...dbConfig, min: 1, max: 2 });
	const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

	beforeEach(() => {
		uncaught.length = 0;
		process.on("uncaughtException", collect);
	});
	afterEach(() => {
		process.off("uncaughtException", collect);
	});
	afterAll(() => pool.close());

	const isAlive = async (pid: number) => {
		const { rows } = await pool.query<{ n: number }>(
			"SELECT count(*)::int AS n FROM pg_stat_activity WHERE pid = $1",
			[pid],
		);
		return rows[0]?.n === 1;
	};

	it("is dropped when it was idle in the pool, and the next query runs", async () => {
		const { rows } = await pool.query<{ pid: number }>(
			"SELECT pg_backend_pid() AS pid, set_config('idle_session_timeout', '100', false)",
		);
		await wait(500);
		expect(await isAlive(rows[0]?.pid ?? 0)).toBe(false);
		expect(uncaught).toEqual([]);
	});

	it("fails only its own transaction when it was in one", async () => {
		await expect(
			pool.transaction(undefined, undefined, async (transaction) => {
				await transaction.query(
					"SELECT set_config('idle_in_transaction_session_timeout', '100', false)",
				);
				await wait(500);
				// raw-sql: the adapter itself is under test, below the ORM
				await transaction.query("SELECT 1");
			}),
		).rejects.toThrow();
		// raw-sql: the adapter itself is under test, below the ORM
		const { rows } = await pool.query<{ one: number }>("SELECT 1 AS one");
		expect(rows[0]?.one).toBe(1);
		expect(uncaught).toEqual([]);
	});

	it("is dropped by a plain pg pool too, as the event bus uses", async () => {
		const { databaseURL, ssl } = dbConfig;
		const plain = surviveClosedConnections(
			new Pool({ connectionString: databaseURL, ssl, max: 1 }),
		);
		// raw-sql: the pool itself is under test, below the ORM
		await plain.query("SELECT set_config('idle_session_timeout', '100', false)");
		await wait(500);
		expect(plain.totalCount).toBe(0);
		// raw-sql: the pool itself is under test, below the ORM
		const { rows } = await plain.query<{ one: number }>("SELECT 1 AS one");
		expect(rows[0]?.one).toBe(1);
		expect(uncaught).toEqual([]);
		await plain.end();
	});
});
