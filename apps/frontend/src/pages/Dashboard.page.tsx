import { Avatar } from "@connected-repo/ui-mui/data-display/Avatar";
import { Typography } from "@connected-repo/ui-mui/data-display/Typography";
import { Alert } from "@connected-repo/ui-mui/feedback/Alert";
import { Fade } from "@connected-repo/ui-mui/feedback/Fade";
import { Button } from "@connected-repo/ui-mui/form/Button";
import { Box } from "@connected-repo/ui-mui/layout/Box";
import { Card } from "@connected-repo/ui-mui/layout/Card";
import { Container } from "@connected-repo/ui-mui/layout/Container";
import { Stack } from "@connected-repo/ui-mui/layout/Stack";
import { NotificationBanner } from "@frontend/components/notifications/NotificationBanner";
import { useSessionInfo } from "@frontend/contexts/UserContext";
import { useActiveTeamId, useWorkspace } from "@frontend/contexts/WorkspaceContext";
import { router } from "@frontend/router";
import { orpc } from "@frontend/utils/orpc.tanstack.client";
import BusinessIcon from "@mui/icons-material/Business";
import PersonIcon from "@mui/icons-material/Person";
import { alpha } from "@mui/material/styles";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { useNavigate } from "react-router";

// Fires on the FIRST Dashboard mount within a single JS runtime. A full
// page load (login callback via `window.location.href`, cold tab open,
// hard refresh) resets this so the empty-entries redirect can run again;
// SPA navigation preserves it, so clicking the Dashboard link within a
// running session renders the dashboard normally regardless of entry count.
let firstRunRedirectChecked = false;

const DashboardPage = () => {
	const navigate = useNavigate();
	// Get user data from session context (provided by AppLayout)
	const { user } = useSessionInfo();
	const { activeWorkspace } = useWorkspace();
	const teamId = useActiveTeamId();

	// Pull the live count of entries from the backend.
	const { data: entries, isLoading: entriesLoading } = useQuery({
		...orpc.journalEntries.getAll.queryOptions(),
		enabled: !!teamId,
	});
	const entryCount = entries?.length ?? 0;

	// First-run redirect: only on cold app open / post-login callback.
	// Manual /dashboard navigation within a running SPA session does NOT
	// redirect — `firstRunRedirectChecked` short-circuits it.
	useEffect(() => {
		if (firstRunRedirectChecked) return;
		if (!teamId) return;
		if (entriesLoading) return;
		if (!entries) return;

		firstRunRedirectChecked = true;
		// The person already chose to go somewhere else while the entries
		// loaded: a redirect now would replace that navigation. Read the
		// router's live state, not `useNavigation()`: the router publishes its
		// state in a transition, so the render that delivers the entries can
		// still show "idle" (or this page) after a click has started a
		// navigation.
		const live = router.state;
		if (live.navigation.state !== "idle") return;
		if (live.location.pathname !== "/dashboard") return;
		if (entries.length === 0) {
			navigate("/journal-entries/new", { replace: true });
		}
	}, [teamId, entriesLoading, entries, navigate]);

	// Avoid a one-frame flash of the empty dashboard on the render that
	// will trigger the first-run redirect. Once the check has run, always
	// render the dashboard — even when entries are empty.
	if (!firstRunRedirectChecked && !entriesLoading && entries && entries.length === 0) {
		return null;
	}

	return (
		<Box
			sx={{
				minHeight: "100vh",
				bgcolor: "background.default",
				py: { xs: 3, md: 4 },
			}}
		>
			<Container maxWidth="lg">
				<Fade in timeout={400}>
					<Stack spacing={4}>
						<NotificationBanner />

						{/* Welcome Header */}
						<Card
							sx={{
								p: { xs: 3, md: 4 },
								// The team's own primary (a team host re-colours it), never a fixed hue.
								background: (theme) =>
									`linear-gradient(135deg, ${theme.palette.primary.main} 0%, ${theme.palette.primary.dark} 100%)`,
								color: "primary.contrastText",
								borderRadius: 2,
								boxShadow: 4,
							}}
						>
							<Stack
								direction={{ xs: "column", sm: "row" }}
								spacing={3}
								sx={{ alignItems: { xs: "center", sm: "flex-start" } }}
							>
								{user?.image && (
									<Avatar
										src={user.image}
										alt={user.name || undefined}
										sx={{
											width: 80,
											height: 80,
											border: "4px solid",
											borderColor: (theme) => alpha(theme.palette.primary.contrastText, 0.3),
											boxShadow: 3,
										}}
									/>
								)}
								<Box sx={{ textAlign: { xs: "center", sm: "left" } }}>
									<Typography variant="h4" sx={{ fontWeight: 600 }} gutterBottom>
										{user?.name ? `Welcome back, ${user.name}` : "Welcome back"}
									</Typography>
									<Typography variant="body1" sx={{ opacity: 0.9 }}>
										{user?.email}
									</Typography>
								</Box>
							</Stack>
						</Card>

						{/* Workspace Status */}
						<Card sx={{ p: 3, borderRadius: 2, border: "1px solid", borderColor: "divider" }}>
							<Stack
								direction="row"
								spacing={2}
								sx={{ alignItems: "center", justifyContent: "space-between" }}
							>
								<Stack direction="row" spacing={2} sx={{ alignItems: "center" }}>
									<Box
										sx={{
											p: 1.5,
											borderRadius: 2,
											bgcolor: activeWorkspace.type === "team" ? "primary.main" : "secondary.main",
											color: "white",
											display: "flex",
										}}
									>
										{activeWorkspace.type === "team" ? <BusinessIcon /> : <PersonIcon />}
									</Box>
									<Box>
										<Typography
											variant="subtitle2"
											color="textSecondary"
											sx={{
												textTransform: "uppercase",
												letterSpacing: "0.05em",
												fontSize: "0.7rem",
												fontWeight: 700,
											}}
										>
											Active Workspace
										</Typography>
										<Typography variant="h6" sx={{ fontWeight: 600 }}>
											{activeWorkspace.name}
										</Typography>
									</Box>
								</Stack>
								<Box sx={{ textAlign: "right" }}>
									<Typography variant="h4" sx={{ fontWeight: 700 }} color="primary">
										{entryCount}
									</Typography>
									<Typography variant="caption" color="textSecondary" sx={{ fontWeight: 600 }}>
										Total Entries
									</Typography>
								</Box>
							</Stack>
						</Card>

						{/* Success Message */}
						<Fade in timeout={600}>
							<Alert
								severity="success"
								sx={{
									borderRadius: 2,
									boxShadow: 1,
								}}
							>
								<Typography variant="body1" sx={{ fontWeight: 500 }}>
									Your account is now active!
								</Typography>
								<Typography variant="body2" color="textSecondary">
									You can now access all features of the application.
								</Typography>
							</Alert>
						</Fade>

						{/* Quick Actions */}
						<Stack spacing={2}>
							<Typography variant="h5" sx={{ fontWeight: 600 }}>
								Quick Actions
							</Typography>
							<Stack direction={{ xs: "column", md: "row" }} spacing={2}>
								<Card
									sx={{
										p: 3,
										flex: 1,
										cursor: "pointer",
										transition: "all 0.2s ease-in-out",
										border: "1px solid",
										borderColor: "divider",
										"&:hover": {
											borderColor: "primary.main",
											transform: "translateY(-4px)",
											boxShadow: 4,
										},
									}}
									onClick={() => navigate(teamId ? `/teams/${teamId}/settings` : "/profile")}
								>
									<Typography variant="h6" gutterBottom sx={{ fontWeight: 600 }}>
										{teamId ? "Team Settings" : "View Profile"}
									</Typography>
									<Typography variant="body2" color="textSecondary" sx={{ mb: 2 }}>
										{teamId
											? "Manage team members and permissions"
											: "Manage your account settings and preferences"}
									</Typography>
									<Button variant="outlined" size="small">
										{teamId ? "Manage Team" : "Go to Profile"}
									</Button>
								</Card>

								<Card
									sx={{
										p: 3,
										flex: 1,
										cursor: "pointer",
										transition: "all 0.2s ease-in-out",
										border: "1px solid",
										borderColor: "divider",
										"&:hover": {
											borderColor: "primary.main",
											transform: "translateY(-4px)",
											boxShadow: 4,
										},
									}}
									onClick={() => navigate("/journal-entries")}
								>
									<Typography variant="h6" gutterBottom sx={{ fontWeight: 600 }}>
										Journal Entries
									</Typography>
									<Typography variant="body2" color="textSecondary" sx={{ mb: 2 }}>
										View and manage your {teamId ? "team's" : "personal"} entries
									</Typography>
									<Button variant="outlined" size="small">
										Manage Entries
									</Button>
								</Card>
							</Stack>
						</Stack>
					</Stack>
				</Fade>
			</Container>
		</Box>
	);
};

export default DashboardPage;
