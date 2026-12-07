import { change } from "../db_script";

// The fingerprint of the Novu workflow code last synced over the bridge (root
// ADR-059): a start whose code matches it leaves Novu, and the dashboard's
// edits, alone.
change(async (db) => {
	await db.createTable("novu_sync_state", (t) => ({
		id: t.string(32).primaryKey(),
		fingerprint: t.string(64),
		syncedAt: t.timestamp(),
	}));
});
