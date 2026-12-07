import { AppDialog } from "@connected-repo/ui-mui/components/AppDialog";
import { describeError } from "@connected-repo/ui-mui/utils/rpc_errors";
import { mirrorToLocalDb } from "@frontend/utils/mirror_to_local_db";
import { orpc } from "@frontend/utils/orpc.tanstack.client";
import { Button, DialogActions, DialogContent, TextField } from "@mui/material";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type React from "react";
import { useState } from "react";
import { toast } from "react-toastify";

interface CreateTeamDialogProps {
	open: boolean;
	onClose: () => void;
}

export default function CreateTeamDialog({ open, onClose }: CreateTeamDialogProps) {
	const [name, setName] = useState("");
	const queryClient = useQueryClient();

	// Every way out forgets what was typed; the dialog asks first while it holds a name.
	const close = () => {
		setName("");
		onClose();
	};

	const createTeamMutation = useMutation(
		orpc.teams.createTeam.mutationOptions({
			onSuccess: async (createdTeam) => {
				// Mirror the freshly-created team into Dexie so the local
				// mirror is consistent immediately, without waiting for the
				// next sync pull cycle.
				await mirrorToLocalDb({ table: "teamsApp", rows: [createdTeam] });
				toast.success("Team created");
				queryClient.invalidateQueries(orpc.teams.getMyTeams.queryOptions({}));
				close();
			},
			onError: (error) => {
				// The server's own sentence for a refusal, never a raw 500 message.
				toast.error(describeError(error));
			},
		}),
	);

	const handleSubmit = (e: React.FormEvent) => {
		e.preventDefault();
		if (!name.trim()) return;
		createTeamMutation.mutate({ name: name.trim() });
	};

	return (
		<AppDialog
			open={open}
			onClose={close}
			title="New team"
			isDirty={name.trim() !== ""}
			pending={createTeamMutation.isPending}
			fullWidth
			maxWidth="xs"
		>
			<form onSubmit={handleSubmit}>
				<DialogContent sx={{ pt: 0 }}>
					<TextField
						autoFocus
						margin="dense"
						label="Team name"
						type="text"
						fullWidth
						variant="outlined"
						value={name}
						onChange={(e) => setName(e.target.value)}
						disabled={createTeamMutation.isPending}
						placeholder="e.g. Engineering Team"
						sx={{ mt: 1 }}
					/>
				</DialogContent>
				<DialogActions sx={{ px: 3, pb: 2 }}>
					<Button onClick={close} color="inherit" disabled={createTeamMutation.isPending}>
						Cancel
					</Button>
					<Button
						type="submit"
						variant="contained"
						disabled={!name.trim() || createTeamMutation.isPending}
					>
						{createTeamMutation.isPending ? "Creating…" : "Create team"}
					</Button>
				</DialogActions>
			</form>
		</AppDialog>
	);
}
