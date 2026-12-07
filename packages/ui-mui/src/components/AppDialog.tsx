import CloseIcon from "@mui/icons-material/Close";
import Box from "@mui/material/Box";
import Dialog, { type DialogProps } from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import { type CSSProperties, type ReactNode, useEffect, useId, useState } from "react";
import { useBackCloses } from "../utils/use_back_closes";
import { useKeyboardInset } from "../utils/use_keyboard_inset";
import { ConfirmDialog } from "./ConfirmDialog";

/** The words of the question a dialog holding unsaved input asks before it goes. */
export const DISCARD_COPY = {
	title: "Discard what you typed?",
	description: "It has not been saved.",
	discard: "Discard",
	keepEditing: "Keep editing",
	close: "Close",
} as const;

export interface AppDialogProps
	extends Omit<DialogProps, "open" | "onClose" | "title" | "aria-labelledby" | "slotProps"> {
	open: boolean;
	/** Closes the dialog. The dialog's own buttons (Cancel, a save) call it directly. */
	onClose: () => void;
	/** The heading, with a close button beside it; the dialog is named by it. */
	title: ReactNode;
	/**
	 * Something typed and not saved: closing the dialog any way but its own
	 * buttons (the close button, the backdrop, Escape, Back) asks first.
	 */
	isDirty?: boolean;
	/** An act is running: the dialog cannot be dismissed until it ends. */
	pending?: boolean;
}

/**
 * The app's dialog: a drawer from the theme (ADR-U04) with a title and a close
 * button, closed by Back (`useBackCloses`), raised above a phone's keyboard
 * (its paper carries `--keyboard-inset`, which the theme reads; the page
 * underneath never moves), and, while `isDirty`, asking "Discard what you
 * typed?" before a close the person may not have meant. Children are the
 * content and the actions (`DialogContent`, `DialogActions`, or a form around
 * both). From Kosh (becceac), which took it from MyPropInfo.
 */
export function AppDialog({
	open,
	onClose,
	title,
	isDirty = false,
	pending = false,
	children,
	...dialogProps
}: AppDialogProps) {
	const [isAskingToDiscard, setIsAskingToDiscard] = useState(false);
	const titleId = useId();
	const keyboardInset = useKeyboardInset(open);

	// Closed from outside while the question was up: the next opening starts afresh.
	useEffect(() => {
		if (!open) setIsAskingToDiscard(false);
	}, [open]);

	const requestClose = () => {
		if (pending) return;
		// Back while the question is up answers it: keep editing.
		if (isAskingToDiscard) {
			setIsAskingToDiscard(false);
			return;
		}
		if (isDirty) setIsAskingToDiscard(true);
		else onClose();
	};
	// Back (the phone's, the browser's) asks or closes instead of leaving the page underneath.
	useBackCloses(open, requestClose);

	const paperStyle: CSSProperties & Record<"--keyboard-inset", string> = {
		"--keyboard-inset": `${keyboardInset}px`,
	};
	return (
		<>
			<Dialog
				{...dialogProps}
				open={open}
				onClose={requestClose}
				aria-labelledby={titleId}
				slotProps={{ paper: { style: paperStyle } }}
			>
				<Box sx={{ display: "flex", alignItems: "flex-start", gap: 1, pr: 1.5 }}>
					<DialogTitle id={titleId} sx={{ flex: 1, minWidth: 0, fontWeight: 700 }}>
						{title}
					</DialogTitle>
					<IconButton
						aria-label={DISCARD_COPY.close}
						onClick={requestClose}
						disabled={pending}
						sx={{ mt: 1.25, width: 44, height: 44 }}
					>
						<CloseIcon />
					</IconButton>
				</Box>
				{children}
			</Dialog>
			<ConfirmDialog
				open={open && isAskingToDiscard}
				title={DISCARD_COPY.title}
				description={DISCARD_COPY.description}
				confirmLabel={DISCARD_COPY.discard}
				cancelLabel={DISCARD_COPY.keepEditing}
				closesOnBack={false}
				onClose={() => setIsAskingToDiscard(false)}
				onConfirm={() => {
					setIsAskingToDiscard(false);
					onClose();
				}}
			/>
		</>
	);
}
