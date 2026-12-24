import { surviveClosedConnections } from "@backend/db/pool_errors.db";
import { AdapterClass } from "pqb/internal";
import { NodePostgresAdapter, type NodePostgresAdapterOptions } from "pqb/node-postgres";

/**
 * Orchid's node-postgres adapter, on a pool that survives the database closing
 * a connection. It keeps its `min` open past any idle time (config.db.ts), so
 * an idle limit on the server always reaches it.
 */
export const createDbAdapter = (config: NodePostgresAdapterOptions) =>
	new AdapterClass({
		driverAdapter: {
			...NodePostgresAdapter,
			configure: (options) => surviveClosedConnections(NodePostgresAdapter.configure(options)),
		},
		config,
	});
