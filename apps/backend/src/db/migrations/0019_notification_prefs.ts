import { change } from "../db_script";

// A person's notification choices per kind and channel (root ADR-059). Null
// means the defaults, which are what the app sent before there was a choice.
change(async (db) => {
	await db.changeTable("users", (t) => ({
		notificationPrefs: t.add(t.json().nullable()),
	}));
});
