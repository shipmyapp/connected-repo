import { describe, expect, it } from "vitest";
import { needsEmailConfirmation, passwordErrorText } from "./password-errors";

describe("password sign-in errors in plain words", () => {
	it("names the usual refusals", () => {
		expect(passwordErrorText({ code: "INVALID_EMAIL_OR_PASSWORD" }, "x")).toMatch(
			/^That email and password don't match/,
		);
		expect(passwordErrorText({ code: "USER_ALREADY_EXISTS" }, "x")).toMatch(
			/^There's already an account for this email/,
		);
		expect(passwordErrorText({ code: "PASSWORD_TOO_SHORT" }, "x")).toBe(
			"Use at least 8 characters.",
		);
		expect(passwordErrorText({ code: "INVALID_TOKEN" }, "x")).toMatch(/expired/);
	});

	it("says to wait when the limits refuse, whatever the code", () => {
		expect(passwordErrorText({ status: 429 }, "x")).toMatch(/Too many tries/);
		expect(passwordErrorText({ code: "TOO_MANY_ATTEMPTS" }, "x")).toMatch(/Too many tries/);
	});

	it("falls back for anything else", () => {
		expect(passwordErrorText({ code: "SOMETHING_NEW", status: 500 }, "Try again.")).toBe(
			"Try again.",
		);
	});

	it("tells an unconfirmed address apart from a wrong password", () => {
		expect(needsEmailConfirmation({ code: "EMAIL_NOT_VERIFIED", status: 403 })).toBe(true);
		expect(needsEmailConfirmation({ code: "INVALID_EMAIL_OR_PASSWORD", status: 401 })).toBe(false);
		// A 403 for another reason is not a confirmation.
		expect(needsEmailConfirmation({ status: 403 })).toBe(false);
	});
});
