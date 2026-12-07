import { db } from "@backend/db/db";
import { defaultContext } from "@backend/test/setup";
import { addMember, createSharedTeam, memberIdOf } from "@backend/test/utils/team.utils";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const notify = vi.fn().mockResolvedValue({ sent: true });

// The test setup has already loaded the handler with the real notify(): load
// it again with notify() faked, on the same database handle (the test transaction).
let handler: typeof import("./created_fanout.notifications.journal_entries.js").journalEntryCreatedFanoutHandler;
beforeAll(async () => {
	vi.resetModules();
	vi.doMock("@backend/modules/notifications/services/notify.notifications.service", () => ({
		notify,
	}));
	vi.doMock("@backend/db/db", () => ({ db }));
	handler = (await import("./created_fanout.notifications.journal_entries.js"))
		.journalEntryCreatedFanoutHandler;
});

const fanOut = (teamId: string, authorUserId: string) =>
	handler({
		input: {
			entryId: "01JTESTENTRY0000000000000",
			teamId,
			authorUserId,
			authorName: "Ada",
			contentPreview: "Hello",
		},
	});

const recipients = (): string[] => notify.mock.calls.map(([call]) => call.userId);

describe("journal_entry_created_fanout", () => {
	beforeEach(() => {
		notify.mockClear();
	});

	it("tells every other member of the team (team ids are ULIDs, not uuids)", async () => {
		if (!defaultContext) throw new Error("test context missing");
		const { teamId, owner } = await createSharedTeam(defaultContext);
		const first = await addMember(owner, teamId, "Member");
		const second = await addMember(owner, teamId, "Member");

		await fanOut(teamId, owner.user.id);

		expect(recipients().sort()).toEqual([first.user.id, second.user.id].sort());
		expect(recipients()).not.toContain(owner.user.id);
		for (const [call] of notify.mock.calls) {
			expect(call.kind).toBe("journal_entry_created");
			expect(call.payload).toMatchObject({
				entryId: "01JTESTENTRY0000000000000",
				authorName: "Ada",
			});
		}
	});

	it("tells nobody when the author is the only member", async () => {
		if (!defaultContext) throw new Error("test context missing");
		const { teamId, owner } = await createSharedTeam(defaultContext);
		await fanOut(teamId, owner.user.id);
		expect(notify).not.toHaveBeenCalled();
	});

	it("skips a member who has left (soft-deleted row)", async () => {
		if (!defaultContext) throw new Error("test context missing");
		const { teamId, owner } = await createSharedTeam(defaultContext);
		const staying = await addMember(owner, teamId, "Member");
		const leaving = await addMember(owner, teamId, "Member");
		const leavingId = await memberIdOf(leaving);
		await db.teamMembers
			.unscope("default")
			.where({ id: leavingId, teamId })
			.update({ deletedAt: Date.now() });

		await fanOut(teamId, owner.user.id);

		expect(recipients()).toEqual([staying.user.id]);
	});

	it("links to the team's own host when it has one", async () => {
		if (!defaultContext) throw new Error("test context missing");
		const { teamId, owner } = await createSharedTeam(defaultContext);
		await addMember(owner, teamId, "Member");
		await db.teamsApp.find(teamId).update({ slug: `fan${Date.now()}` });
		await fanOut(teamId, owner.user.id);
		const call = notify.mock.calls[0]?.[0];
		expect(call?.payload.appUrl).toMatch(/^https?:\/\//);
	});

	it("throws only when every recipient failed, so pg-tbus retries", async () => {
		if (!defaultContext) throw new Error("test context missing");
		const { teamId, owner } = await createSharedTeam(defaultContext);
		await addMember(owner, teamId, "Member");
		await addMember(owner, teamId, "Member");
		notify.mockRejectedValueOnce(new Error("down"));
		await expect(fanOut(teamId, owner.user.id)).resolves.toBeUndefined();
		notify.mockRejectedValueOnce(new Error("down")).mockRejectedValueOnce(new Error("down"));
		await expect(fanOut(teamId, owner.user.id)).rejects.toThrow("all 2 notifications failed");
	});
});
