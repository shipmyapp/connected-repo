import LoginPage from "@superadmin/pages/Login.page";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

const social = vi.hoisted(() => vi.fn());
vi.mock("@superadmin/utils/auth.client", () => ({
	authClient: { signIn: { social } },
}));

const renderLogin = (path = "/login") =>
	render(
		<MemoryRouter initialEntries={[path]}>
			<LoginPage />
		</MemoryRouter>,
	);

const googleButton = () =>
	screen.getByRole<HTMLButtonElement>("button", { name: /continue with google/i });

afterEach(() => {
	cleanup();
	social.mockReset();
	vi.restoreAllMocks();
});

describe("console sign-in (from MPI 1ece99fe)", () => {
	it("says so when Google sign-in cannot start, and gives the button back", async () => {
		social.mockRejectedValue(new Error("PROVIDER_NOT_FOUND"));
		vi.spyOn(console, "error").mockImplementation(() => {});
		renderLogin();

		fireEvent.click(googleButton());

		expect((await screen.findByRole("alert")).textContent).toContain("Google sign-in didn't start");
		expect(googleButton().disabled).toBe(false);
	});

	it("says so when the backend answers without a Google address", async () => {
		social.mockResolvedValue({ url: undefined });
		renderLogin();

		fireEvent.click(googleButton());

		expect((await screen.findByRole("alert")).textContent).toContain("Google sign-in didn't start");
	});

	it("shows no error before a try", () => {
		renderLogin();
		expect(screen.queryByRole("alert")).toBeNull();
	});
});
