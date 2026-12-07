import { When } from "@connected-repo/ui-mui/components/When";
import { Chip } from "@connected-repo/ui-mui/data-display/Chip";
import { Typography } from "@connected-repo/ui-mui/data-display/Typography";
import { QueryState } from "@connected-repo/ui-mui/feedback/QueryState";
import { Button } from "@connected-repo/ui-mui/form/Button";
import { Box } from "@connected-repo/ui-mui/layout/Box";
import { PageHeader } from "@connected-repo/ui-mui/layout/PageHeader";
import { Stack } from "@connected-repo/ui-mui/layout/Stack";
import { type DataColumn, DataTable } from "@connected-repo/ui-mui/table/DataTable";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import { SubdomainCard } from "@superadmin/components/SubdomainCard";
import { orpc, type SuperAdminOutputs } from "@superadmin/utils/orpc.client";
import { useQuery } from "@tanstack/react-query";
import { Link as RouterLink, useParams } from "react-router";

type Member = SuperAdminOutputs["getTeam"]["members"][number];

const memberColumns: DataColumn<Member>[] = [
	{
		id: "name",
		header: "Name",
		value: (m) => m.userName ?? "",
		cell: (m) => m.userName ?? <Typography color="text.disabled">Invited</Typography>,
	},
	{ id: "contact", header: "Email / phone", value: (m) => m.email ?? m.phoneNumber ?? "—" },
	{
		id: "role",
		header: "Role",
		value: (m) => m.role,
		cell: (m) => (
			<Chip
				label={m.role}
				size="small"
				variant="outlined"
				color={m.role === "Owner" ? "primary" : "default"}
			/>
		),
	},
	{ id: "addedAt", header: "Added", value: (m) => m.addedAt, cell: (m) => <When at={m.addedAt} /> },
	{
		id: "joinedAt",
		header: "Joined",
		value: (m) => m.joinedAt,
		cell: (m) => <When at={m.joinedAt} />,
	},
];

export default function TeamDetailPage() {
	const { teamId = "" } = useParams<{ teamId: string }>();
	const detail = useQuery({
		...orpc.getTeam.queryOptions({ input: { teamId } }),
		enabled: !!teamId,
	});

	return (
		<Stack spacing={3}>
			<Button
				component={RouterLink}
				to="/teams"
				startIcon={<ArrowBackIcon />}
				sx={{ alignSelf: "flex-start", color: "text.secondary" }}
			>
				Teams
			</Button>
			<QueryState query={detail}>
				{({ team, members }) => (
					<>
						<PageHeader
							title={team.name}
							description={`${team.personalTeamForUserId ? "Personal team · " : ""}id ${team.id}`}
							actions={
								<Typography color="text.secondary">
									Created <When at={team.createdAt} />
								</Typography>
							}
						/>
						<SubdomainCard key={team.slug ?? ""} teamId={team.id} slug={team.slug} />
						<Box>
							<Typography variant="h6" sx={{ fontWeight: 700, mb: 1 }}>
								Members ({members.length})
							</Typography>
							<DataTable
								label="Members"
								columns={memberColumns}
								data={members}
								initialSort={{ id: "addedAt", desc: false }}
							/>
						</Box>
					</>
				)}
			</QueryState>
		</Stack>
	);
}
