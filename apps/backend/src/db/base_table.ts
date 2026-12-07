import { getRequestContext } from "@backend/lib/request-context";
import { omitKeys } from "@backend/utils/omit.utils";
import {
	API_PRODUCT_REQUEST_STATUS_ENUM,
	API_REQUEST_METHOD_ENUM,
	apiProductSkuEnum,
	FILE_TABLE_NAME_ENUM,
	FILE_TYPE_ENUM,
	PG_TBUS_TASK_STATUS_ENUM,
	TEAM_MEMBER_ROLE_ENUM,
	THEME_SETTING_ENUM,
	WEBHOOK_STATUS_ENUM,
} from "@connected-repo/zod-schemas/enums.zod";
import { createBaseTable } from "orchid-orm";
import { nodePostgresSchemaConfig } from "pqb/node-postgres";
import { ulid } from "ulid";

/**
 * Convert a Postgres timestamp value to microseconds-since-epoch, as a base-10
 * string. Used as the wire format for `updatedAt` on every sync-able table so
 * the two-cursor pull protocol can order rows with strict `>` / `<` semantics
 * at microsecond precision. String because JSON has no bigint and the value
 * overflows Number.MAX_SAFE_INTEGER around year 2255.
 */
function parseMicrosecondsToEpochStr(input: unknown): string {
	if (!input) return "0";

	const dateStr = input instanceof Date ? input.toISOString() : String(input);
	const msEpoch = BigInt(Date.parse(dateStr));

	const match = dateStr.match(/\.(\d+)/);
	if (!match?.[1]) return (msEpoch * 1000n).toString();

	const fullFraction = match[1].padEnd(6, "0");
	const microsecondsStr = fullFraction.slice(3, 6);
	return (msEpoch * 1000n + BigInt(microsecondsStr)).toString();
}

/**
 * Fills a column from the request context on insert as a runtime default,
 * never `setOnCreate` (see `ulidWithDefault`). Set on the column's data rather
 * than with `.default()`, because `.readOnly().default()` types the column as
 * an optional create input that is also forbidden; this way it stays plain
 * `readOnly` while it behaves exactly as `.default(fn)`, evaluated per row.
 */
const stampedOnInsert = <Column extends { data: { default?: unknown } }>(
	column: Column,
	value: () => unknown,
): Column => {
	column.data.default = value;
	return column;
};

export const BaseTable = createBaseTable({
	autoForeignKeys: false,
	nowSQL: `clock_timestamp()`,
	snakeCase: true,
	// Required since orchid-orm 1.72 when using the node-postgres adapter —
	// aligns column encoding/parsing with node-postgres's parser table.
	// Without this, types like int8/numeric/timestamp can decode as the
	// wrong runtime type (string vs number) silently.
	schemaConfig: nodePostgresSchemaConfig,

	columnTypes: (t) => ({
		...t,
		// Decimal helpers — consistent precision across price/quantity/amount columns.
		percent: () => t.decimal(5, 2),
		price: () => t.decimal(10, 2),
		quantity: () => t.decimal(11, 3),
		amount: () => t.decimal(15, 2),

		apiProductSkuEnum: () => t.enum("api_product_enum", apiProductSkuEnum),
		apiRequestMethodEnum: () => t.enum("api_request_method_enum", API_REQUEST_METHOD_ENUM),
		apiProductRequestStatusEnum: () => t.enum("api_status_enum", API_PRODUCT_REQUEST_STATUS_ENUM),
		fileTableNameEnum: () => t.enum("file_table_name_enum", FILE_TABLE_NAME_ENUM),
		fileTypeEnum: () => t.enum("file_type_enum", FILE_TYPE_ENUM),
		pgTbusTaskStatusEnum: () => t.enum("pg_tbus_task_status_enum", PG_TBUS_TASK_STATUS_ENUM),
		teamMemberRoleEnum: () => t.enum("team_member_role_enum", TEAM_MEMBER_ROLE_ENUM),
		themeSettingEnum: () => t.enum("theme_setting_enum", THEME_SETTING_ENUM),
		timestampNumber: () => t.timestamp().asNumber(),
		ulid: () => t.string(26),
		// Client-side ULID default. Never pair a runtime default (this, any
		// `.default(fn)`) with a `setOnCreate` column on one table: pqb 0.73 lists
		// hook-set columns before runtime-default columns in an INSERT but writes
		// their values after, so when the caller gives neither the two swap (the
		// id lands in team_id, the team id in id: a foreign-key or duplicate-pkey
		// error). Stamp from the request context with a runtime default instead
		// (`stampedOnInsert`); `tenant_scope.test.ts` guards it.
		ulidWithDefault: () => t.string(26).default(() => ulid()),
		webhookStatusEnum: () => t.enum("webhook_status_enum", WEBHOOK_STATUS_ENUM),

		/**
		 * `updatedAt` is transported as a µs-string so the pull-delta protocol
		 * can order rows with strict `>` / `<` semantics at microsecond precision.
		 * Use this on every sync-able table (journal_entries, files, prompts,
		 * teams_app, team_members, etc.). Auth / session / log tables that are
		 * NOT part of the sync engine can use `timestampsAsNumbers()` instead
		 * to keep the older ms-epoch shape.
		 */
		timestamps: () => ({
			createdAt: t.timestamps().createdAt.asNumber(),
			updatedAt: t.timestamps().updatedAt.parse(parseMicrosecondsToEpochStr),
		}),

		/** Legacy ms-epoch timestamps for tables outside the sync engine. */
		timestampsAsNumbers: () => ({
			createdAt: t.timestamps().createdAt.asNumber(),
			updatedAt: t.timestamps().updatedAt.asNumber(),
		}),

		/**
		 * Standard column bundle for team-scoped domain tables. Stamps `teamId`
		 * and `createdByTeamMemberId` from the AsyncLocalStorage request
		 * context on every insert, making tenant-leak bugs impossible at the
		 * ORM layer. Use `omit` to drop fields per-table where needed.
		 *
		 * `editedByTeamMemberId` is intentionally NOT readOnly or stamped —
		 * routes must spread the current actor onto every .update() payload.
		 * Hook-driven cascading writes need to re-stamp it; readOnly would
		 * reject the legitimate refresh.
		 */
		idAndAuditTimestamps: <
			OmitKeys extends
				| "id"
				| "teamId"
				| "clientCreatedAt"
				| "clientEditedAt"
				| "createdByTeamMemberId"
				| "editedByTeamMemberId"
				| "deletedAt"
				| "createdAt"
				| "updatedAt" = never,
		>(options?: {
			omit?: OmitKeys[];
		}) => {
			const allFields = {
				id: t.string(26).primaryKey(),
				teamId: stampedOnInsert(
					t
						.string(26)
						.foreignKey("teams_app", "id", {
							onUpdate: "RESTRICT",
							onDelete: "CASCADE",
						})
						.readOnly(),
					() => {
						const ctx = getRequestContext();
						if (!ctx) throw new Error("No request context — cannot set teamId");
						return ctx.tenantTeamId;
					},
				),
				clientCreatedAt: t.timestamp().asNumber(),
				clientEditedAt: t.timestamp().nullable().asNumber(),
				createdByTeamMemberId: stampedOnInsert(
					t.string(26).readOnly().foreignKey("team_members", "id", {
						onUpdate: "RESTRICT",
						onDelete: "SET NULL",
					}),
					() => {
						const ctx = getRequestContext();
						if (!ctx) throw new Error("No request context — cannot set createdByTeamMemberId");
						return ctx.teamMemberId;
					},
				),
				editedByTeamMemberId: t.string(26).nullable().foreignKey("team_members", "id", {
					onUpdate: "RESTRICT",
					onDelete: "SET NULL",
				}),
				deletedAt: t.timestamp().asNumber().nullable(),
				createdAt: t.timestamps().createdAt.asNumber(),
				updatedAt: t.timestamps().updatedAt.parse(parseMicrosecondsToEpochStr),
			};

			return (options?.omit ? omitKeys(allFields, options.omit) : allFields) as Omit<
				typeof allFields,
				OmitKeys
			>;
		},
	}),
});

export const { sql } = BaseTable;
