import { When } from "@connected-repo/ui-mui/components/When";
import { Chip } from "@connected-repo/ui-mui/data-display/Chip";
import { QueryState } from "@connected-repo/ui-mui/feedback/QueryState";
import { TextField } from "@connected-repo/ui-mui/form/TextField";
import { PageHeader } from "@connected-repo/ui-mui/layout/PageHeader";
import { Stack } from "@connected-repo/ui-mui/layout/Stack";
import { type DataColumn, DataTable } from "@connected-repo/ui-mui/table/DataTable";
import Link from "@mui/material/Link";
import { orpc, type SuperAdminOutputs } from "@superadmin/utils/orpc.client";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link as RouterLink } from "react-router";

type TeamRow = SuperAdminOutputs["listTeams"]["rows"][number];

const columns: DataColumn<TeamRow>[] = [
	{
		id: "name",
		header: "Team",
		value: (team) => team.name,
		cell: (team) => (
			<Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
				<Link component={RouterLink} to={`/teams/${team.id}`}>
					{team.name}
				</Link>
				{team.personalTeamForUserId && <Chip label="Personal" size="small" variant="outlined" />}
			</Stack>
		),
	},
	{ id: "owner", header: "Owner", value: (team) => team.ownerEmail ?? "—" },
	{
		id: "memberCount",
		header: "Members",
		align: "right",
		width: 110,
		value: (team) => team.memberCount,
		cell: (team) => <span style={{ fontVariantNumeric: "tabular-nums" }}>{team.memberCount}</span>,
	},
	{
		id: "createdAt",
		header: "Created",
		value: (team) => team.createdAt,
		cell: (team) => <When at={team.createdAt} />,
	},
];

/** Every team, newest first; the search runs on the server (name). */
export default function TeamsPage() {
	const [search, setSearch] = useState("");
	const [debounced, setDebounced] = useState("");
	useEffect(() => {
		const t = setTimeout(() => setDebounced(search.trim()), 250);
		return () => clearTimeout(t);
	}, [search]);

	const teams = useQuery(
		orpc.listTeams.queryOptions({
			input: { search: debounced || undefined, limit: 200, offset: 0 },
		}),
	);

	return (
		<>
			<PageHeader
				title="Teams"
				description={
					teams.data
						? `${teams.data.total} team${teams.data.total === 1 ? "" : "s"}; the 200 newest are listed.`
						: undefined
				}
				actions={
					<TextField
						placeholder="Search by name"
						value={search}
						onChange={(e) => setSearch(e.target.value)}
						sx={{ minWidth: { sm: 320 } }}
					/>
				}
			/>
			<QueryState query={teams} isEmpty={(d) => d.rows.length === 0} emptyText="No teams match.">
				{(d) => (
					<DataTable
						label="Teams"
						columns={columns}
						data={d.rows}
						initialSort={{ id: "createdAt", desc: true }}
					/>
				)}
			</QueryState>
		</>
	);
}
