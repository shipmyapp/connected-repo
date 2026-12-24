import { db } from "@backend/db/db";
import { auth } from "@backend/modules/auth/auth.config";
import { journalEntriesRouter } from "@backend/modules/journal-entries/journal-entries.router";
import { defaultContext } from "@backend/test/setup";
import { createJournalEntryFixture } from "@connected-repo/zod-schemas/journal_entry.fixture";
import { userImageZod } from "@connected-repo/zod-schemas/user.zod";
import { createRouterClient } from "@orpc/server";
import { ulid } from "ulid";
import { describe, expect, it } from "vitest";

const PATH = "/media/avatar/user-1/abc123.webp";

const requireContext = () => {
	if (!defaultContext) throw new Error("No signed-in test user");
	return defaultContext;
};

const imageOf = (id: string) => db.users.find(id).get("image");

const signUp = (image: string) =>
	auth.api.signUpEmail({
		body: {
			email: `image-${ulid().toLowerCase()}@example.com`,
			password: "password123",
			name: "Pat Doe",
			journalReminderTimes: [],
			image,
		},
	});

describe("a person's picture", () => {
	it("is a web address or a path on the app's own host", () => {
		for (const ok of ["https://example.com/a.png", PATH]) {
			expect(userImageZod.safeParse(ok).success, ok).toBe(true);
		}
		for (const bad of [
			"",
			"avatar.png",
			"javascript:alert(1)",
			"data:image/png;base64,AAAA",
			"//elsewhere.example/a.png",
			"/\\elsewhere.example/a.png",
			"/a b.png",
			`/${"a".repeat(600)}`,
		]) {
			expect(userImageZod.safeParse(bad).success, bad).toBe(false);
		}
	});

	it("kept as a path does not break the entries that show their author", async () => {
		const context = requireContext();
		await db.users.find(context.user.id).update({ image: PATH });
		const client = createRouterClient(journalEntriesRouter, { context });
		await client.create(createJournalEntryFixture());
		const mine = await client.getAll({});
		expect(mine[0]?.author?.image).toBe(PATH);
		const byUser = await client.getByUser({ authorUserId: context.user.id });
		expect(byUser[0]?.author?.image).toBe(PATH);
	});

	it("is refused on a profile update when it is neither", async () => {
		const { reqHeaders, user } = requireContext();
		const update = (image: string | null) =>
			auth.api.updateUser({ body: { image }, headers: reqHeaders });
		await expect(update("not-a-picture")).rejects.toMatchObject({
			body: { code: "INVALID_IMAGE" },
		});
		expect(await imageOf(user.id)).toBe(user.image);
		await update(PATH);
		expect(await imageOf(user.id)).toBe(PATH);
		await update(null);
		expect(await imageOf(user.id)).toBeNull();
	});

	it("is left out at sign-up when it is neither: the account matters more", async () => {
		const { user } = await signUp("not-a-picture");
		expect(await imageOf(user.id)).toBeNull();
		const kept = await signUp("https://example.com/a.png");
		expect(await imageOf(kept.user.id)).toBe("https://example.com/a.png");
	});
});
