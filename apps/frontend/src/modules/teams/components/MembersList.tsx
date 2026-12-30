import { ConfirmDialog } from "@connected-repo/ui-mui/components/ConfirmDialog";
import { Avatar } from "@connected-repo/ui-mui/data-display/Avatar";
import { Typography } from "@connected-repo/ui-mui/data-display/Typography";
import { Box } from "@connected-repo/ui-mui/layout/Box";
import { Paper } from "@connected-repo/ui-mui/layout/Paper";
import type { TeamAppMemberSelectAll } from "@connected-repo/zod-schemas/team_app.zod";
import { orpc } from "@frontend/utils/orpc.tanstack.client";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import PersonIcon from "@mui/icons-material/Person";
import PersonRemoveIcon from "@mui/icons-material/PersonRemove";
import VerifiedUserIcon from "@mui/icons-material/VerifiedUser";
import {
	Chip,
	Divider,
	IconButton,
	ListItemIcon,
	Menu,
	MenuItem,
	Table,
	TableBody,
	TableCell,
	TableContainer,
	TableHead,
	TableRow,
} from "@mui/material";
import { useMutation } from "@tanstack/react-query";
import type React from "react";
import { useState } from "react";
import { toast } from "react-toastify";

interface MembersListProps {
	members: TeamAppMemberSelectAll[];
	onUpdate: () => void;
}

/** Left out at phone width, where the row keeps the address, the role and the menu. */
const NOT_ON_PHONES = { display: { xs: "none", sm: "table-cell" } };

export function MembersList({ members, onUpdate }: MembersListProps) {
	const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
	const [selectedMember, setSelectedMember] = useState<TeamAppMemberSelectAll | null>(null);
	const [removing, setRemoving] = useState<TeamAppMemberSelectAll | null>(null);

	const removeMutation = useMutation(
		orpc.teams.removeTeamMember.mutationOptions({
			onSuccess: () => {
				toast.success("Member removed");
				setRemoving(null);
				onUpdate();
			},
		}),
	);

	const updateRoleMutation = useMutation(
		orpc.teams.updateMemberRole.mutationOptions({
			onSuccess: () => {
				toast.success("Role changed");
				onUpdate();
			},
		}),
	);

	const handleMenuOpen = (event: React.MouseEvent<HTMLElement>, member: TeamAppMemberSelectAll) => {
		setAnchorEl(event.currentTarget);
		setSelectedMember(member);
	};

	const handleMenuClose = () => {
		setAnchorEl(null);
		setSelectedMember(null);
	};

	// Removing someone is destructive: ask first (the menu closes and clears
	// `selectedMember`, so the dialog keeps its own copy).
	const handleRemove = () => {
		setRemoving(selectedMember);
		handleMenuClose();
	};

	const handleRoleChange = (role: "Owner" | "Admin" | "Member") => {
		if (selectedMember) {
			updateRoleMutation.mutate({
				id: selectedMember.id,
				role,
			});
		}
		handleMenuClose();
	};

	return (
		<TableContainer component={Paper} sx={{ borderRadius: 3, boxShadow: 2 }}>
			<Table>
				<TableHead sx={{ bgcolor: "action.hover" }}>
					<TableRow>
						<TableCell sx={{ fontWeight: 700 }}>Member</TableCell>
						<TableCell sx={{ fontWeight: 700 }}>Role</TableCell>
						<TableCell sx={{ ...NOT_ON_PHONES, fontWeight: 700 }}>Status</TableCell>
						<TableCell align="right"></TableCell>
					</TableRow>
				</TableHead>
				<TableBody>
					{members.map((member) => (
						<TableRow key={member.id} hover>
							<TableCell>
								<Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
									<Avatar
										sx={{
											display: { xs: "none", sm: "flex" },
											width: 32,
											height: 32,
											bgcolor: "primary.main",
											fontSize: "0.875rem",
										}}
									>
										{member.email?.charAt(0).toUpperCase()}
									</Avatar>
									<Box>
										<Typography variant="body2" sx={{ fontWeight: 600, overflowWrap: "anywhere" }}>
											{member.email}
										</Typography>
										{member.userId && (
											<Typography variant="caption" color="textSecondary">
												Linked to account
											</Typography>
										)}
										{!member.joinedAt && (
											<Typography
												variant="caption"
												color="textSecondary"
												sx={{ display: { xs: "block", sm: "none" } }}
											>
												Pending
											</Typography>
										)}
									</Box>
								</Box>
							</TableCell>
							<TableCell>
								<Chip
									label={member.role}
									size="small"
									color={
										member.role === "Owner"
											? "primary"
											: member.role === "Admin"
												? "secondary"
												: "default"
									}
									sx={{ fontWeight: 600 }}
								/>
							</TableCell>
							<TableCell sx={NOT_ON_PHONES}>
								{member.joinedAt ? (
									<Chip label="Joined" size="small" color="success" variant="outlined" />
								) : (
									<Chip label="Pending" size="small" color="warning" variant="outlined" />
								)}
							</TableCell>
							<TableCell align="right">
								<IconButton
									aria-label={`Options for ${member.email ?? member.phoneNumber ?? "this member"}`}
									onClick={(e) => handleMenuOpen(e, member)}
								>
									<MoreVertIcon />
								</IconButton>
							</TableCell>
						</TableRow>
					))}
				</TableBody>
			</Table>

			<Menu anchorEl={anchorEl} open={Boolean(anchorEl)} onClose={handleMenuClose}>
				<Typography variant="overline" sx={{ px: 2, py: 0.5, color: "text.secondary" }}>
					Change Role
				</Typography>
				<MenuItem
					onClick={() => handleRoleChange("Admin")}
					disabled={selectedMember?.role === "Admin"}
				>
					<ListItemIcon>
						<VerifiedUserIcon fontSize="small" />
					</ListItemIcon>
					Make Admin
				</MenuItem>
				<MenuItem
					onClick={() => handleRoleChange("Member")}
					disabled={selectedMember?.role === "Member"}
				>
					<ListItemIcon>
						<PersonIcon fontSize="small" />
					</ListItemIcon>
					Make Member
				</MenuItem>
				<Divider />
				<MenuItem onClick={handleRemove} sx={{ color: "error.main" }}>
					<ListItemIcon>
						<PersonRemoveIcon fontSize="small" color="error" />
					</ListItemIcon>
					Remove from Team
				</MenuItem>
			</Menu>
			<ConfirmDialog
				open={removing !== null}
				title="Remove this member?"
				description={`${removing?.email ?? removing?.phoneNumber ?? "This member"} loses access to this team at once.`}
				confirmLabel="Remove"
				pendingLabel="Removing…"
				pending={removeMutation.isPending}
				error={removeMutation.error?.message ?? null}
				onClose={() => {
					setRemoving(null);
					removeMutation.reset();
				}}
				onConfirm={() => removing && removeMutation.mutate({ id: removing.id })}
			/>
		</TableContainer>
	);
}
