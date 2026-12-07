// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { isBusy, isQuietPath } from "./install-quiet";

describe("isQuietPath", () => {
	it("holds the offer before sign-in and on the pages outside the app's shell", () => {
		for (const path of [
			"/auth/login",
			"/oauth/consent",
			"/account/deletion-pending",
			"/legal/accept",
		]) {
			expect(isQuietPath(path)).toBe(true);
		}
	});

	it("offers it in the app", () => {
		for (const path of ["/", "/dashboard", "/profile", "/journal-entries/new", "/authors"]) {
			expect(isQuietPath(path)).toBe(false);
		}
	});
});

describe("isBusy", () => {
	afterEach(() => {
		document.body.innerHTML = "";
	});

	it("is busy while a dialog or drawer is open", () => {
		document.body.innerHTML = '<div role="dialog" aria-modal="true"></div>';
		expect(isBusy(document)).toBe(true);
	});

	it("is busy while a field has the focus", () => {
		document.body.innerHTML = "<textarea></textarea>";
		document.querySelector("textarea")?.focus();
		expect(isBusy(document)).toBe(true);
	});

	it("is free otherwise", () => {
		document.body.innerHTML = '<button type="button">Go</button><div role="dialog"></div>';
		document.querySelector("button")?.focus();
		expect(isBusy(document)).toBe(false);
	});
});
