import { expect, test } from "./fixtures";

/**
 * Back closes what is open over a page: the phone's or the browser's Back
 * shuts the dialog and stays on the page; a dialog holding something typed
 * asks before throwing it away (ui-mui ADR-U11). From Kosh becceac.
 */
test("Back closes a dialog, and asks first when something was typed", async ({ page }) => {
	await page.goto("/profile");
	const newTeam = page.getByRole("button", { name: "New team" });
	await expect(newTeam).toBeVisible();
	const dialog = page.getByRole("dialog", { name: "Create New Team" });
	const discard = page.getByRole("dialog", { name: "Discard what you typed?" });

	// Nothing typed: Back closes it and the page stays.
	await newTeam.click();
	await expect(dialog).toBeVisible();
	await page.goBack();
	await expect(dialog).toBeHidden();
	await expect(discard).toHaveCount(0);
	await expect(page).toHaveURL(/\/profile$/);

	// Something typed: Back asks first, and Keep editing keeps it.
	await newTeam.click();
	await expect(dialog).toBeVisible();
	const name = dialog.getByRole("textbox").first();
	await name.fill("Weekend crew");
	await page.goBack();
	await expect(discard).toBeVisible();
	await discard.getByRole("button", { name: "Keep editing" }).click();
	await expect(discard).toBeHidden();
	await expect(name).toHaveValue("Weekend crew");
	await expect(page).toHaveURL(/\/profile$/);

	// Back again, and Discard: it closes, still on the page, with nothing kept.
	await page.goBack();
	await discard.getByRole("button", { name: "Discard" }).click();
	await expect(page.getByRole("dialog")).toHaveCount(0);
	await expect(page).toHaveURL(/\/profile$/);
	await newTeam.click();
	await expect(dialog.getByRole("textbox").first()).toHaveValue("");
	await dialog.getByRole("button", { name: "Close" }).click();
	await expect(dialog).toBeHidden();
});
