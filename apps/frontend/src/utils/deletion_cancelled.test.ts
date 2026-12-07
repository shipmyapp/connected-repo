import { describe, expect, it, vi } from "vitest";
import { settlePendingDeletion } from "./deletion_cancelled";

const pending = { user: { id: "u1", deletionRequestedAt: "2026-12-01T00:00:00.000Z" } };
const kept = { user: { id: "u1", deletionRequestedAt: null } };

describe("a sign-in that cancelled a deletion", () => {
	it("reads past the cookie copy and says the deletion was cancelled", async () => {
		const readUncached = vi.fn().mockResolvedValue(kept);
		const result = await settlePendingDeletion(pending, { alreadyUncached: false, readUncached });
		expect(readUncached).toHaveBeenCalledOnce();
		expect(result).toEqual({ session: kept, cancelled: true });
	});

	it("still pending on the server: the deletion page, no notice", async () => {
		const readUncached = vi.fn().mockResolvedValue(pending);
		expect(await settlePendingDeletion(pending, { alreadyUncached: false, readUncached })).toEqual({
			session: pending,
			cancelled: false,
		});
	});

	it("reads nothing more when the copy is not pending or the read was already uncached", async () => {
		const readUncached = vi.fn();
		await settlePendingDeletion(kept, { alreadyUncached: false, readUncached });
		await settlePendingDeletion(pending, { alreadyUncached: true, readUncached });
		expect(readUncached).not.toHaveBeenCalled();
	});

	it("keeps the copy when the extra read fails", async () => {
		const readUncached = vi.fn().mockRejectedValue(new Error("offline"));
		expect(await settlePendingDeletion(pending, { alreadyUncached: false, readUncached })).toEqual({
			session: pending,
			cancelled: false,
		});
	});
});
