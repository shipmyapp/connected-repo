// @vitest-environment jsdom
import { AppDialog } from "@connected-repo/ui-mui/components/AppDialog";
import { renderWithTheme } from "@frontend/test/render";
import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

/** A form dialog as the app writes one: open from the start, dirty once something is typed. */
const FormDialog = ({ onClosed }: { onClosed: () => void }) => {
	const [open, setOpen] = useState(true);
	const [name, setName] = useState("");
	const close = () => {
		setOpen(false);
		onClosed();
	};
	return (
		<AppDialog open={open} onClose={close} title="Create team" isDirty={name.trim() !== ""}>
			<input aria-label="Team name" value={name} onChange={(e) => setName(e.target.value)} />
			<button type="button" onClick={close}>
				Cancel
			</button>
		</AppDialog>
	);
};

const discardQuestion = () => screen.queryByRole("dialog", { name: "Discard what you typed?" });
const typeName = (value: string) =>
	fireEvent.change(screen.getByLabelText("Team name"), { target: { value } });
const goBack = async () => {
	await act(async () => {
		window.history.back();
		await new Promise((resolve) => window.setTimeout(resolve, 20));
	});
};

describe("AppDialog", () => {
	afterEach(() => cleanup());

	it("closes at once from its close button when nothing was typed", () => {
		const onClosed = vi.fn();
		renderWithTheme(<FormDialog onClosed={onClosed} />);
		expect(screen.getByRole("dialog", { name: "Create team" })).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Close" }));
		expect(onClosed).toHaveBeenCalledTimes(1);
		expect(discardQuestion()).toBeNull();
	});

	it("asks before the close button throws away what was typed; Keep editing keeps it", async () => {
		const onClosed = vi.fn();
		renderWithTheme(<FormDialog onClosed={onClosed} />);
		typeName("Ravi");
		fireEvent.click(screen.getByRole("button", { name: "Close" }));
		expect(discardQuestion()).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Keep editing" }));
		await waitFor(() => expect(discardQuestion()).toBeNull());
		expect(onClosed).not.toHaveBeenCalled();
		expect(screen.getByLabelText<HTMLInputElement>("Team name").value).toBe("Ravi");
	});

	it("asks on Escape, and Discard closes", () => {
		const onClosed = vi.fn();
		renderWithTheme(<FormDialog onClosed={onClosed} />);
		typeName("Ravi");
		fireEvent.keyDown(screen.getByRole("dialog", { name: "Create team" }), { key: "Escape" });
		expect(discardQuestion()).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Discard" }));
		expect(onClosed).toHaveBeenCalledTimes(1);
	});

	it("leaves its own Cancel alone: an explicit choice closes without asking", () => {
		const onClosed = vi.fn();
		renderWithTheme(<FormDialog onClosed={onClosed} />);
		typeName("Ravi");
		fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
		expect(onClosed).toHaveBeenCalledTimes(1);
		expect(discardQuestion()).toBeNull();
	});

	it("asks on Back when something was typed, and a second Back keeps editing", async () => {
		const onClosed = vi.fn();
		renderWithTheme(<FormDialog onClosed={onClosed} />);
		typeName("Ravi");
		await goBack();
		expect(discardQuestion()).toBeTruthy();
		expect(onClosed).not.toHaveBeenCalled();
		await goBack();
		await waitFor(() => expect(discardQuestion()).toBeNull());
		expect(onClosed).not.toHaveBeenCalled();
	});

	it("closes on Back when nothing was typed", async () => {
		const onClosed = vi.fn();
		renderWithTheme(<FormDialog onClosed={onClosed} />);
		await goBack();
		expect(onClosed).toHaveBeenCalledTimes(1);
	});

	it("cannot be dismissed while an act runs", () => {
		const onClose = vi.fn();
		renderWithTheme(
			<AppDialog open onClose={onClose} title="Saving" pending>
				<span>Working</span>
			</AppDialog>,
		);
		fireEvent.click(screen.getByRole("button", { name: "Close" }));
		fireEvent.keyDown(screen.getByRole("dialog", { name: "Saving" }), { key: "Escape" });
		expect(onClose).not.toHaveBeenCalled();
	});
});
