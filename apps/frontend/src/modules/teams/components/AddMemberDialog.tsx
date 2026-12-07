import { AppDialog } from "@connected-repo/ui-mui/components/AppDialog";
import { Button } from "@connected-repo/ui-mui/form/Button";
import type { TeamInviteRole } from "@connected-repo/zod-schemas/team_app.zod";
import { orpc } from "@frontend/utils/orpc.tanstack.client";
import {
	DialogActions,
	DialogContent,
	FormControl,
	InputLabel,
	MenuItem,
	Select,
	TextField,
} from "@mui/material";
import { useMutation } from "@tanstack/react-query";
import type React from "react";
import { useState } from "react";
import { toast } from "react-toastify";

interface AddMemberDialogProps {
	open: boolean;
	onClose: () => void;
	onSuccess: () => void;
}

// `teamId` is derived from the `x-team-id` header on the backend, not sent
// in the body — see teamAppMemberAddInputZod.
export function AddMemberDialog({ open, onClose, onSuccess }: AddMemberDialogProps) {
	const [email, setEmail] = useState("");
	const [role, setRole] = useState<TeamInviteRole>("Member");

	// Every way out forgets what was typed; the dialog asks first while it holds an address.
	const close = () => {
		setEmail("");
		setRole("Member");
		onClose();
	};

	const mutation = useMutation(
		orpc.teams.addTeamMember.mutationOptions({
			onSuccess: () => {
				toast.success("Invitation sent successfully");
				onSuccess();
				close();
			},
		}),
	);

	const handleSubmit = (e: React.FormEvent) => {
		e.preventDefault();
		if (!email) return;
		mutation.mutate({ email, role });
	};

	return (
		<AppDialog
			open={open}
			onClose={close}
			title="Invite Team Member"
			isDirty={email.trim() !== ""}
			pending={mutation.isPending}
			fullWidth
			maxWidth="xs"
		>
			<form onSubmit={handleSubmit}>
				<DialogContent sx={{ display: "flex", flexDirection: "column", gap: 3, pt: 1 }}>
					<TextField
						label="Email Address"
						type="email"
						fullWidth
						value={email}
						onChange={(e) => setEmail(e.target.value)}
						required
						autoFocus
						placeholder="colleague@example.com"
					/>
					<FormControl fullWidth>
						<InputLabel>Role</InputLabel>
						<Select
							value={role}
							label="Role"
							onChange={(e) => setRole(e.target.value as TeamInviteRole)}
						>
							<MenuItem value="Admin">Admin</MenuItem>
							<MenuItem value="Member">Member</MenuItem>
						</Select>
					</FormControl>
				</DialogContent>
				<DialogActions sx={{ p: 3, pt: 0 }}>
					<Button onClick={close} color="inherit" disabled={mutation.isPending}>
						Cancel
					</Button>
					<Button type="submit" variant="contained" disabled={!email || mutation.isPending}>
						{mutation.isPending ? "Inviting..." : "Send Invitation"}
					</Button>
				</DialogActions>
			</form>
		</AppDialog>
	);
}
