import { AppDialog } from "@connected-repo/ui-mui/components/AppDialog";
import { Typography } from "@connected-repo/ui-mui/data-display/Typography";
import { DialogActions, DialogContent } from "@connected-repo/ui-mui/feedback/Dialog";
import { Button } from "@connected-repo/ui-mui/form/Button";
import { TextField } from "@connected-repo/ui-mui/form/TextField";
import { Stack } from "@connected-repo/ui-mui/layout/Stack";
import { describeError } from "@connected-repo/ui-mui/utils/rpc_errors";
import { purgeAfterOf } from "@connected-repo/zod-schemas/account.zod";
import { orpc } from "@superadmin/utils/orpc.client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "react-toastify";

export type AccountDeletionAction = "cancel" | "purge";

interface AccountDeletionDialogProps {
	/** The account that asked to be deleted; null keeps the dialog closed. */
	user: {
		id: string;
		email: string | null;
		name: string;
		deletionRequestedAt: number | null;
	} | null;
	action: AccountDeletionAction;
	onClose: () => void;
}

/**
 * Keep an account that asked to be deleted, or delete it now, with the
 * reason recorded in the audit trail. Operators never start a deletion.
 * A typed reason is not dropped by a stray tap outside or Back: the dialog
 * asks first (`AppDialog` `isDirty`).
 */
export function AccountDeletionDialog({ user, action, onClose }: AccountDeletionDialogProps) {
	const [reason, setReason] = useState("");
	const queryClient = useQueryClient();
	const done = (message: string) => {
		toast.success(message);
		void queryClient.invalidateQueries({ queryKey: orpc.listUsers.key() });
		void queryClient.invalidateQueries({ queryKey: orpc.auditList.key() });
		close();
	};
	const keep = useMutation(
		orpc.cancelAccountDeletion.mutationOptions({ onSuccess: () => done("Account kept.") }),
	);
	const purge = useMutation(
		orpc.purgeAccountNow.mutationOptions({ onSuccess: () => done("Account deleted.") }),
	);
	const mutation = action === "cancel" ? keep : purge;
	const close = () => {
		setReason("");
		keep.reset();
		purge.reset();
		onClose();
	};
	const who = user?.email ?? user?.name;
	const purgeDate =
		user?.deletionRequestedAt != null
			? new Intl.DateTimeFormat(undefined, { dateStyle: "long" }).format(
					purgeAfterOf(user.deletionRequestedAt),
				)
			: "";
	const confirmLabel = action === "cancel" ? "Keep account" : "Delete now";
	return (
		<AppDialog
			open={user !== null}
			onClose={close}
			title={action === "cancel" ? "Keep this account?" : "Delete this account now?"}
			isDirty={reason.trim() !== ""}
			pending={mutation.isPending}
			fullWidth
			maxWidth="xs"
		>
			<DialogContent>
				<Stack spacing={2}>
					<Typography color="text.secondary">
						{action === "cancel"
							? `Clears the deletion request of ${who}. They can sign in and use the app at once.`
							: `Deletes ${who} and everything in it now instead of on ${purgeDate}. This can't be undone.`}
					</Typography>
					<TextField
						label="Reason (kept in the audit trail)"
						value={reason}
						onChange={(e) => setReason(e.target.value)}
						required
						fullWidth
						multiline
						minRows={2}
					/>
					{mutation.error && <Typography color="error">{describeError(mutation.error)}</Typography>}
				</Stack>
			</DialogContent>
			<DialogActions sx={{ px: 3, pb: 2 }}>
				<Button
					onClick={close}
					color="inherit"
					disabled={mutation.isPending}
					sx={{ minHeight: 44 }}
				>
					Cancel
				</Button>
				<Button
					onClick={() => user && mutation.mutate({ userId: user.id, reason })}
					variant="contained"
					color={action === "cancel" ? "primary" : "error"}
					disabled={mutation.isPending}
					sx={{ minHeight: 44 }}
				>
					{mutation.isPending ? `${confirmLabel}…` : confirmLabel}
				</Button>
			</DialogActions>
		</AppDialog>
	);
}
