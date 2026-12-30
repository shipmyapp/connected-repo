import { When } from "@connected-repo/ui-mui/components/When";
import { List, ListItemButton, ListItemText } from "@connected-repo/ui-mui/data-display/List";
import { Typography } from "@connected-repo/ui-mui/data-display/Typography";
import { QueryState } from "@connected-repo/ui-mui/feedback/QueryState";
import { Button } from "@connected-repo/ui-mui/form/Button";
import { Box } from "@connected-repo/ui-mui/layout/Box";
import { Card } from "@connected-repo/ui-mui/layout/Card";
import { Container } from "@connected-repo/ui-mui/layout/Container";
import { PageHeader } from "@connected-repo/ui-mui/layout/PageHeader";
import { Stack } from "@connected-repo/ui-mui/layout/Stack";
import { NotificationBanner } from "@frontend/components/notifications/NotificationBanner";
import { useSessionInfo } from "@frontend/contexts/UserContext";
import { useActiveTeamId, useWorkspace } from "@frontend/contexts/WorkspaceContext";
import { router } from "@frontend/router";
import { orpc } from "@frontend/utils/orpc.tanstack.client";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { Link as RouterLink, useNavigate } from "react-router";

// Fires on the FIRST Dashboard mount within a single JS runtime. A full
// page load (login callback via `window.location.href`, cold tab open,
// hard refresh) resets this so the empty-entries redirect can run again;
// SPA navigation preserves it, so clicking the Dashboard link within a
// running session renders the dashboard normally regardless of entry count.
let firstRunRedirectChecked = false;

/** How many of the latest entries the dashboard lists. */
const LATEST = 3;
const latestOf = <T extends { createdAt: number | string | Date }>(entries: T[]) =>
	[...entries]
		.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
		.slice(0, LATEST);

const DashboardPage = () => {
	const navigate = useNavigate();
	// Get user data from session context (provided by AppLayout)
	const { user } = useSessionInfo();
	const { activeWorkspace } = useWorkspace();
	const teamId = useActiveTeamId();

	// Pull the live count of entries from the backend.
	const entriesQuery = useQuery({
		...orpc.journalEntries.getAll.queryOptions(),
		enabled: !!teamId,
	});
	const { data: entries, isLoading: entriesLoading } = entriesQuery;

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
		<Container maxWidth="md" sx={{ py: { xs: 1, md: 3 } }}>
			<Stack spacing={3}>
				<NotificationBanner />

				<PageHeader
					title={user?.name ? `Welcome back, ${user.name}` : "Welcome back"}
					description={activeWorkspace.name}
					actions={
						<Button variant="contained" component={RouterLink} to="/journal-entries/new">
							New entry
						</Button>
					}
				/>

				<QueryState
					query={entriesQuery}
					isEmpty={(all) => all.length === 0}
					emptyText="No entries yet. Write your first one."
				>
					{(all) => (
						<>
							<Box>
								<Typography
									variant="h2"
									component="p"
									sx={{ fontWeight: 700, fontVariantNumeric: "tabular-nums" }}
								>
									{all.length}
								</Typography>
								<Typography color="textSecondary">
									{all.length === 1 ? "entry" : "entries"}, the last one{" "}
									<When at={Math.max(...all.map((e) => new Date(e.createdAt).getTime()))} />
								</Typography>
							</Box>

							<Box component="section" aria-labelledby="latest-entries">
								<Stack
									direction="row"
									sx={{ alignItems: "center", justifyContent: "space-between", mb: 1 }}
								>
									<Typography id="latest-entries" variant="h6" component="h2">
										Latest
									</Typography>
									<Button component={RouterLink} to="/journal-entries">
										See all
									</Button>
								</Stack>
								<Card>
									<List disablePadding>
										{latestOf(all).map((entry, i) => (
											<ListItemButton
												key={entry.id}
												component={RouterLink}
												to={`/journal-entries/${entry.id}`}
												divider={i < Math.min(all.length, LATEST) - 1}
											>
												<ListItemText
													primary={entry.content}
													secondary={<When at={new Date(entry.createdAt).getTime()} />}
													slotProps={{ primary: { noWrap: true } }}
												/>
											</ListItemButton>
										))}
									</List>
								</Card>
							</Box>
						</>
					)}
				</QueryState>
			</Stack>
		</Container>
	);
};

export default DashboardPage;
