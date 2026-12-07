import { When } from "@connected-repo/ui-mui/components/When";
import { Chip } from "@connected-repo/ui-mui/data-display/Chip";
import { QueryState } from "@connected-repo/ui-mui/feedback/QueryState";
import { Button } from "@connected-repo/ui-mui/form/Button";
import { TextField } from "@connected-repo/ui-mui/form/TextField";
import { ToggleButton } from "@connected-repo/ui-mui/form/ToggleButton";
import { ToggleButtonGroup } from "@connected-repo/ui-mui/form/ToggleButtonGroup";
import { PageHeader } from "@connected-repo/ui-mui/layout/PageHeader";
import { Stack } from "@connected-repo/ui-mui/layout/Stack";
import { type DataColumn, DataTable } from "@connected-repo/ui-mui/table/DataTable";
import { purgeAfterOf } from "@connected-repo/zod-schemas/account.zod";
import type { SuperAdminAppFilter } from "@connected-repo/zod-schemas/super_admin.zod";
import {
	type AccountDeletionAction,
	AccountDeletionDialog,
} from "@superadmin/components/AccountDeletionDialog";
import { SignOutEverywhereDialog } from "@superadmin/components/SignOutEverywhereDialog";
import { PLATFORM_LABEL, UserDevicesDialog } from "@superadmin/components/UserDevicesDialog";
import { orpc, type SuperAdminOutputs } from "@superadmin/utils/orpc.client";
import { useQuery } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useMemo, useState } from "react";

type UserRow = SuperAdminOutputs["listUsers"]["rows"][number];

type RowCellProps = { user: UserRow };

/** What the row buttons open; the page provides it around the table. */
type UserActions = {
	signOut: (user: UserRow) => void;
	deletion: (user: UserRow, action: AccountDeletionAction) => void;
	devices: (user: UserRow) => void;
};
const UserActionsContext = createContext<UserActions>({
	signOut: () => {},
	deletion: () => {},
	devices: () => {},
});

/** Where the app is installed, or where it was wanted and never arrived (to call and help). */
function AppCell({ user }: RowCellProps) {
	const { devices } = useContext(UserActionsContext);
	const app = user.app;
	const installed = app.installedOn.map((platform) => PLATFORM_LABEL[platform]).join(" · ");
	const tried = app.triedOn.map((platform) => PLATFORM_LABEL[platform]).join(" · ");
	return (
		<>
			{installed ? (
				<Chip size="small" color="success" label={installed} />
			) : (
				<Chip size="small" color="warning" variant="outlined" label="Not installed" />
			)}{" "}
			{tried && <Chip size="small" color="warning" label={`Tried: ${tried}`} />}{" "}
			{app.devices > 0 && (
				<Button size="small" onClick={() => devices(user)}>
					{app.devices} device{app.devices === 1 ? "" : "s"}
				</Button>
			)}
		</>
	);
}

function DeletionCell({ user }: RowCellProps) {
	const { deletion } = useContext(UserActionsContext);
	const requestedAt = user.deletionRequestedAt;
	if (requestedAt === null) return "—";
	return (
		<>
			Scheduled · <When at={purgeAfterOf(requestedAt)} />{" "}
			<Button size="small" onClick={() => deletion(user, "cancel")}>
				Keep
			</Button>
			<Button size="small" color="error" onClick={() => deletion(user, "purge")}>
				Delete now
			</Button>
		</>
	);
}

function SignOutCell({ user }: RowCellProps) {
	const { signOut } = useContext(UserActionsContext);
	return (
		<Button size="small" color="error" onClick={() => signOut(user)}>
			Sign out everywhere
		</Button>
	);
}

const columns: DataColumn<UserRow>[] = [
	{ id: "name", header: "Name", value: (u) => u.name },
	{ id: "email", header: "Email", value: (u) => u.email ?? "—" },
	{ id: "phone", header: "Phone", value: (u) => u.phoneNumber ?? "—" },
	{
		id: "createdAt",
		header: "Signed up",
		value: (u) => u.createdAt,
		cell: (u) => <When at={u.createdAt} />,
	},
	{
		id: "app",
		header: "App",
		minWidth: 200,
		value: (u) => u.app.installedOn.length,
		cell: (u) => <AppCell user={u} />,
	},
	{
		id: "lastOpened",
		header: "Last opened installed",
		value: (u) => u.app.lastOpenedInstalledAt ?? 0,
		cell: (u) =>
			u.app.lastOpenedInstalledAt === null ? "—" : <When at={u.app.lastOpenedInstalledAt} />,
	},
	{
		id: "deletion",
		header: "Deletion",
		minWidth: 200,
		value: (u) => u.deletionRequestedAt ?? 0,
		cell: (u) => <DeletionCell user={u} />,
	},
	{ id: "id", header: "User id", value: (u) => u.id, cell: (u) => <code>{u.id}</code> },
	{ id: "actions", header: "", width: 190, cell: (u) => <SignOutCell user={u} /> },
];

/** Every account, newest first; the search runs on the server (name or email). */
export default function UsersPage() {
	const [search, setSearch] = useState("");
	const [debounced, setDebounced] = useState("");
	const [app, setApp] = useState<SuperAdminAppFilter | "all">("all");
	const [signingOut, setSigningOut] = useState<UserRow | null>(null);
	const [devicesOf, setDevicesOf] = useState<UserRow | null>(null);
	const [deletion, setDeletion] = useState<{ user: UserRow; action: AccountDeletionAction } | null>(
		null,
	);
	useEffect(() => {
		const t = setTimeout(() => setDebounced(search.trim()), 250);
		return () => clearTimeout(t);
	}, [search]);

	const users = useQuery(
		orpc.listUsers.queryOptions({
			input: {
				search: debounced || undefined,
				app: app === "all" ? undefined : app,
				limit: 200,
				offset: 0,
			},
		}),
	);

	// The setters are stable: the actions never change.
	const actions = useMemo<UserActions>(
		() => ({
			signOut: setSigningOut,
			deletion: (user, action) => setDeletion({ user, action }),
			devices: setDevicesOf,
		}),
		[],
	);

	return (
		<>
			<PageHeader
				title="Users"
				description={
					users.data
						? `${users.data.total} user${users.data.total === 1 ? "" : "s"}; the 200 newest are listed.`
						: undefined
				}
				actions={
					<Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
						<ToggleButtonGroup
							size="small"
							exclusive
							value={app}
							onChange={(_, value: SuperAdminAppFilter | "all" | null) => setApp(value ?? "all")}
							aria-label="App"
						>
							<ToggleButton value="all">Everyone</ToggleButton>
							<ToggleButton value="not_installed">Not installed</ToggleButton>
							<ToggleButton value="tried">Tried, not installed</ToggleButton>
							<ToggleButton value="installed">Installed</ToggleButton>
						</ToggleButtonGroup>
						<TextField
							placeholder="Search by name or email"
							value={search}
							onChange={(e) => setSearch(e.target.value)}
							sx={{ minWidth: { sm: 320 } }}
						/>
					</Stack>
				}
			/>
			<QueryState query={users} isEmpty={(d) => d.rows.length === 0} emptyText="No users match.">
				{(d) => (
					<UserActionsContext.Provider value={actions}>
						<DataTable
							label="Users"
							columns={columns}
							data={d.rows}
							initialSort={{ id: "createdAt", desc: true }}
						/>
					</UserActionsContext.Provider>
				)}
			</QueryState>
			<SignOutEverywhereDialog user={signingOut} onClose={() => setSigningOut(null)} />
			<UserDevicesDialog user={devicesOf} onClose={() => setDevicesOf(null)} />
			<AccountDeletionDialog
				user={deletion?.user ?? null}
				action={deletion?.action ?? "cancel"}
				onClose={() => setDeletion(null)}
			/>
		</>
	);
}
