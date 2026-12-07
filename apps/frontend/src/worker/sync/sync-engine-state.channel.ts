/**
 * Broadcast channel for the sync engine's transient in-memory state:
 * whether a cycle is in flight (`isRunning`) and how many file uploads
 * are (`uploadsInFlight`). Persistent state (lastAttemptedAt,
 * lastCompletedAt, lastError) already rides on the `syncState` Dexie
 * table + `"db-updates"` channel; the sync-status UI reads that via the
 * normal DataWorker path. This channel only carries what is too
 * transient to be worth a Dexie write on every phase transition.
 *
 * Producers: `sync.orchestrator.ts` (`isRunning`) and
 * `file_upload.worker.ts` (`uploadsInFlight`), worker realm.
 * Consumers: `<SyncBubble />` via `useSyncStatus` (`isRunning`) and
 * `lib/app-update` (both: a new version is not taken while either is
 * busy), main thread.
 */

export const SYNC_ENGINE_STATE_CHANNEL = "sync-engine-state";

export interface SyncEngineStateMessage {
	isRunning: boolean;
}

export interface UploadsInFlightMessage {
	uploadsInFlight: number;
}
