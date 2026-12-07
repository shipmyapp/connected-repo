// @vitest-environment jsdom
import { AppToastContainer } from "@connected-repo/ui-mui/feedback/AppToastContainer";
import { ThemeContextProvider } from "@connected-repo/ui-mui/theme/ThemeContext";
import Dialog from "@mui/material/Dialog";
import { act, render, screen } from "@testing-library/react";
import { toast } from "react-toastify";
import { describe, expect, it } from "vitest";

const hiddenAncestor = (element: Element): Element | null => {
	for (let node: Element | null = element; node; node = node.parentElement) {
		if (node.getAttribute("aria-hidden") === "true") return node;
	}
	return null;
};

describe("AppToastContainer", () => {
	it("keeps a toast said while a dialog is open out of aria-hidden", async () => {
		render(
			<ThemeContextProvider>
				<AppToastContainer />
				<Dialog open>
					<p>Dialog body</p>
				</Dialog>
			</ThemeContextProvider>,
		);
		act(() => {
			toast("Saved");
		});
		const message = await screen.findByText("Saved");
		expect(hiddenAncestor(message)).toBeNull();
		expect(message.closest("[data-app-toasts]")?.parentElement).toBe(document.body);
	});
});
