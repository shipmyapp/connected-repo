// @vitest-environment jsdom
import { renderWithTheme } from "@frontend/test/render";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const signInEmail = vi.hoisted(() => vi.fn());

vi.mock("@frontend/configs/env.config", () => ({
	env: { VITE_USER_APP_URL: "https://app.example.test" },
}));
vi.mock("@frontend/utils/auth.client", () => ({
	authClient: { signIn: { email: signInEmail, social: vi.fn() } },
}));

const { ReauthDialog } = await import("./ReauthDialog");

const renderDialog = (providers: string[], onSignedIn = vi.fn()) => {
	renderWithTheme(
		<ReauthDialog
			open
			providers={providers}
			resume="delete-account"
			email="pat@example.com"
			onClose={vi.fn()}
			onSignedIn={onSignedIn}
		/>,
	);
	return onSignedIn;
};

describe("ReauthDialog with a password (ADR-047)", () => {
	afterEach(() => {
		cleanup();
		vi.clearAllMocks();
	});

	it("confirms with the password in place and carries on", async () => {
		signInEmail.mockResolvedValueOnce({ data: {}, error: null });
		const onSignedIn = renderDialog(["credential", "google"]);
		expect(screen.getByText("Continue with Google")).toBeDefined();
		fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: "a-long-password" } });
		fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
		await vi.waitFor(() => expect(onSignedIn).toHaveBeenCalledOnce());
		expect(signInEmail).toHaveBeenCalledWith({
			email: "pat@example.com",
			password: "a-long-password",
			rememberMe: true,
		});
	});

	it("says so when the password is wrong, and stays", async () => {
		signInEmail.mockResolvedValueOnce({
			data: null,
			error: { code: "INVALID_EMAIL_OR_PASSWORD", status: 401 },
		});
		const onSignedIn = renderDialog(["credential"]);
		fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: "wrong-one" } });
		fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
		expect((await screen.findByRole("alert")).textContent).toMatch(/don't match/);
		expect(onSignedIn).not.toHaveBeenCalled();
	});

	it("shows no password field to a Google-only account", () => {
		renderDialog(["google"]);
		expect(screen.queryByLabelText(/^Password/)).toBeNull();
	});
});
