// @vitest-environment jsdom
import { renderWithTheme } from "@frontend/test/render";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const client = vi.hoisted(() => ({
	signInEmail: vi.fn(),
	signUpEmail: vi.fn(),
	requestPasswordReset: vi.fn(),
	sendVerificationEmail: vi.fn(),
}));

vi.mock("@frontend/utils/auth.client", () => ({
	authClient: {
		signIn: { email: client.signInEmail },
		signUp: { email: client.signUpEmail },
		requestPasswordReset: client.requestPasswordReset,
		sendVerificationEmail: client.sendVerificationEmail,
	},
}));

const { EmailPasswordForm } = await import("./EmailPasswordForm");

const replace = vi.fn();

const renderForm = () =>
	renderWithTheme(
		<EmailPasswordForm
			appOrigin="https://app.example.test"
			callbackURL="https://app.example.test/dashboard"
		/>,
	);

const fill = (label: RegExp, value: string) =>
	fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("EmailPasswordForm", () => {
	beforeEach(() => {
		vi.stubGlobal("location", { ...window.location, replace });
	});
	afterEach(() => {
		cleanup();
		vi.unstubAllGlobals();
		vi.clearAllMocks();
	});

	it("signs in and goes in with one replace", async () => {
		client.signInEmail.mockResolvedValueOnce({ data: {}, error: null });
		renderForm();
		fill(/^Email/, " pat@example.com ");
		fill(/^Password/, "a-long-password");
		fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
		await vi.waitFor(() =>
			expect(replace).toHaveBeenCalledWith("https://app.example.test/dashboard"),
		);
		expect(client.signInEmail).toHaveBeenCalledWith({
			email: "pat@example.com",
			password: "a-long-password",
			rememberMe: true,
		});
	});

	it("an unconfirmed address offers a new link to the confirmation page", async () => {
		client.signInEmail.mockResolvedValueOnce({
			data: null,
			error: { code: "EMAIL_NOT_VERIFIED", status: 403 },
		});
		client.sendVerificationEmail.mockResolvedValueOnce({ data: {}, error: null });
		renderForm();
		fill(/^Email/, "pat@example.com");
		fill(/^Password/, "a-long-password");
		fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
		expect(await screen.findByRole("status")).toHaveProperty(
			"textContent",
			expect.stringContaining("Confirm pat@example.com first."),
		);
		fireEvent.click(screen.getByRole("button", { name: "Send again" }));
		await vi.waitFor(() =>
			expect(client.sendVerificationEmail).toHaveBeenCalledWith({
				email: "pat@example.com",
				callbackURL: "https://app.example.test/auth/verified",
			}),
		);
		expect(replace).not.toHaveBeenCalled();
	});

	it("a new account waits for its confirmation where one is asked", async () => {
		client.signUpEmail.mockResolvedValueOnce({ data: { token: null }, error: null });
		renderForm();
		fireEvent.click(screen.getByRole("button", { name: "Create an account" }));
		fill(/^Your name/, "Pat Doe");
		fill(/^Email/, "pat@example.com");
		fill(/^Password/, "a-long-password");
		fireEvent.click(screen.getByRole("button", { name: "Create account" }));
		expect(await screen.findByRole("status")).toHaveProperty(
			"textContent",
			expect.stringContaining("Check pat@example.com for a link"),
		);
		expect(client.signUpEmail.mock.lastCall?.[0]).toMatchObject({
			name: "Pat Doe",
			callbackURL: "https://app.example.test/auth/verified",
			journalReminderTimes: [],
		});
		expect(replace).not.toHaveBeenCalled();
	});

	it("forgot password answers the same whatever the address", async () => {
		client.requestPasswordReset.mockResolvedValueOnce({ data: { status: true }, error: null });
		renderForm();
		fireEvent.click(screen.getByRole("button", { name: "Forgot password?" }));
		fill(/^Email/, "nobody@example.com");
		fireEvent.click(screen.getByRole("button", { name: "Email me a link" }));
		expect(await screen.findByRole("status")).toHaveProperty(
			"textContent",
			"If nobody@example.com has an account, a link to set a new password is on its way. It works for one hour.",
		);
		expect(client.requestPasswordReset).toHaveBeenCalledWith({
			email: "nobody@example.com",
			redirectTo: "https://app.example.test/auth/reset-password",
		});
	});
});
