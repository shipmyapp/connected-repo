import { BaseTable } from "@backend/db/base_table";

/**
 * The last workflow code synced to Novu (root ADR-059): one row, id
 * `workflows`, with the fingerprint of `src/novu/workflows` and `src/novu/lib`
 * at that sync. A start whose code has the same fingerprint leaves Novu alone,
 * so an edit made in the dashboard survives restarts (`novu/sync_state.ts`).
 */
export class NovuSyncStateTable extends BaseTable {
	readonly table = "novu_sync_state";

	columns = this.setColumns((t) => ({
		id: t.string(32).primaryKey(),
		fingerprint: t.string(64),
		syncedAt: t.timestampNumber(),
	}));
}
