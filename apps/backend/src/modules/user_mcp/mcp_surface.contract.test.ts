import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { userAppRouter } from "@backend/routers/user_app/user_app.router";
import { getEventIteratorSchemaDetails } from "@orpc/contract";
import { traverseContractProcedures, unlazyRouter } from "@orpc/server";
import { describe, expect, it } from "vitest";
import { z } from "zod";

/**
 * Connected apps follow the app (root ADR-045; from MyPropInfo 76586797). A
 * person's AI app works through the MCP's tools, which call the app's own
 * procedures. So a change to the app is a change for the AI app too, and this
 * test makes it be looked at in the same pull request:
 *
 * 1. Every user-app procedure is called by a tool, or named below with why it
 *    is not (yet). A new procedure fails here until someone decides.
 * 2. Every field (input and output) of every procedure a tool calls is in
 *    `mcp_surface.snapshot.txt`. A field added, renamed or removed fails here
 *    until someone has checked the tool that wraps it (its arguments, its
 *    description, the words an AI reads), then updates the snapshot with
 *    `yarn workspace @connected-repo/backend test:contract -u`.
 */

/** Never for a connected app, and why. A `router.*` entry covers the whole router. */
const NOT_FOR_CONNECTED_APPS: Record<string, string> = {
	"account.*":
		"The person's own account (deletion, sessions, data export, legal), in the app; its sensitive acts need a recent sign-in a connected app never has (ADR-046, ADR-047).",
	"cdn.*": "Upload plumbing for the app's own file path.",
	"connectedApps.*": "Managing connected apps is the person's, in the app, never an app's own.",
	"devices.*": "This device's record (ADR-042); a connected app is not a device.",
	"files.pullBundles": "The offline sync path (ADR-F03); tools read with get procedures.",
	"files.pushCdnUpdates": "The upload pipeline's own step (ADR-023).",
	"journalEntries.pullBundles": "The offline sync path (ADR-F03).",
	"journalEntries.pushCreates": "The offline queue's path; tools write through create.",
	"journalEntries.delete": "Deleting cannot be undone: done in the app.",
	"me.asks": "This device's asks (ADR-043).",
	"me.recordAsk": "This device's asks (ADR-043).",
	health: "Not the person's.",
	"notifications.registerDevice": "A device's push address.",
	"notifications.revokeDevice": "A device's push address.",
	"notifications.inboxCredentials": "The app's in-app inbox.",
	"notifications.testSendPush": "A development aid for a device.",
	"notifications.preferences": "How the person is reached is theirs to set, in the app (ADR-059).",
	"notifications.setPreferences":
		"How the person is reached is theirs to set, in the app (ADR-059).",
	"prompts.pullBundles": "The offline sync path (ADR-F03).",
	"teams.pullBundles": "The offline sync path (ADR-F03).",
	"teams.pullMembersDelta": "The offline sync path (ADR-F03).",
	"teams.listMyActiveTeamIds": "The device's local-data reconciliation (ADR-048).",
	"teams.getBrandingBySlug": "A team host's public branding (ADR-035).",
	"teams.getDefaultTeam": "The app's first load.",
	"teams.setActiveTeam":
		"A connected app never moves the person's active team; it names a team per call (ADR-045).",
	"teams.createTeam": "Team administration is the person's, in the app (ADR-021).",
	"teams.updateTeam": "Team administration is the person's, in the app (ADR-021).",
	"teams.deleteTeam": "Team administration is the person's, in the app (ADR-048).",
	"teams.leaveTeam": "Team administration is the person's, in the app (ADR-048).",
	"teams.addTeamMember": "Team administration is the person's, in the app (ADR-021).",
	"teams.removeTeamMember": "Team administration is the person's, in the app (ADR-021).",
	"teams.updateMemberRole": "Team administration is the person's, in the app (ADR-021).",
};

/** Offered in the app but not yet to connected apps, each waiting on a decision. */
const NOT_YET: Record<string, string> = {
	"files.create": "Attachments: an AI app has no upload path yet.",
	"files.getByTableId": "Attachments, with files.create.",
	"journalEntries.update": "Editing an entry; create is the one journal write so far.",
	"journalEntries.getByUser": "The person's entries across teams; the tools read per team.",
	"notifications.getReminderTimes": "Reminder times could be a tool.",
	"notifications.setReminderTimes": "Reminder times could be a tool.",
	"prompts.getRandomActive": "A random prompt; the tools list them.",
};

const TOOLS_DIR = join(__dirname, "tools");

/** The procedures the tools call, as `router.procedure`, read from the tools' own source. */
const wrappedProcedures = (): Set<string> => {
	const wrapped = new Set<string>();
	const read = (dir: string) => {
		for (const entry of readdirSync(dir, { withFileTypes: true })) {
			const path = join(dir, entry.name);
			if (entry.isDirectory()) read(path);
			else if (entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts")) {
				for (const match of readFileSync(path, "utf8").matchAll(
					/\bapp(?:\([^)]*\))?\.(\w+)\.(\w+)\s*\(/g,
				)) {
					wrapped.add(`${match[1]}.${match[2]}`);
				}
			}
		}
	};
	read(TOOLS_DIR);
	return wrapped;
};

const isZod = (schema: unknown): schema is z.ZodType =>
	typeof schema === "object" && schema !== null && "_zod" in schema;

type JsonSchema = {
	properties?: Record<string, JsonSchema>;
	items?: JsonSchema | JsonSchema[];
	anyOf?: JsonSchema[];
	oneOf?: JsonSchema[];
	allOf?: JsonSchema[];
	additionalProperties?: JsonSchema | boolean;
	$defs?: Record<string, JsonSchema>;
	$ref?: string;
};

/** Every field path of a schema (`address.title`, `units[].kind`), sorted. */
const fieldsOf = (schema: unknown, io: "input" | "output"): string[] => {
	if (!isZod(schema)) return [];
	const iterator = getEventIteratorSchemaDetails(schema as never);
	const target = iterator?.yields ?? schema;
	if (!isZod(target)) return [];
	const json = z.toJSONSchema(target, {
		io,
		unrepresentable: "any",
	}) as JsonSchema;
	const defs = json.$defs ?? {};
	const paths = new Set<string>();
	const walk = (
		node: JsonSchema | boolean | undefined,
		path: string,
		depth: number,
		seen: Set<JsonSchema>,
	) => {
		if (!node || typeof node !== "object" || seen.has(node) || depth > 6) return;
		const inner = new Set(seen).add(node);
		if (node.$ref) walk(defs[node.$ref.replace(/^#\/\$defs\//, "")], path, depth, inner);
		for (const [key, child] of Object.entries(node.properties ?? {})) {
			const childPath = path ? `${path}.${key}` : key;
			paths.add(childPath);
			walk(child, childPath, depth + 1, inner);
		}
		for (const child of Array.isArray(node.items) ? node.items : node.items ? [node.items] : []) {
			walk(child, `${path}[]`, depth + 1, inner);
		}
		for (const list of [node.anyOf, node.oneOf, node.allOf])
			for (const child of list ?? []) walk(child, path, depth, inner);
		if (typeof node.additionalProperties === "object")
			walk(node.additionalProperties, `${path}.*`, depth + 1, inner);
	};
	walk(json, "", 0, new Set());
	return [...paths].sort();
};

const proceduresOf = async () => {
	const router = await unlazyRouter(userAppRouter);
	const procedures: { path: string; input: unknown; output: unknown }[] = [];
	const lazies = traverseContractProcedures({ router, path: [] }, ({ contract, path }) => {
		procedures.push({
			path: path.join("."),
			input: contract["~orpc"].inputSchema,
			output: contract["~orpc"].outputSchema,
		});
	});
	expect(lazies).toEqual([]);
	return procedures;
};

const isListed = (path: string, list: Record<string, string>) =>
	path in list || `${path.split(".")[0]}.*` in list;

describe("connected apps follow the app", () => {
	it("wraps every procedure of the app in a tool, or says why not", async () => {
		const wrapped = wrappedProcedures();
		const procedures = await proceduresOf();
		const undecided = procedures
			.map(({ path }) => path)
			.filter(
				(path) =>
					!wrapped.has(path) && !isListed(path, NOT_FOR_CONNECTED_APPS) && !isListed(path, NOT_YET),
			)
			.map(
				(path) =>
					`${path}: new in the app. Give it a tool in modules/user_mcp/tools, or add it to NOT_FOR_CONNECTED_APPS (or NOT_YET) here with why.`,
			);
		expect(undecided).toEqual([]);

		// A tool calling a procedure the app no longer has, and a listed one it has lost, both go.
		const known = new Set(procedures.map(({ path }) => path));
		const routers = new Set(procedures.map(({ path }) => path.split(".")[0]));
		const gone = [
			...[...wrapped]
				.filter((path) => !known.has(path))
				.map((path) => `${path}: a tool calls it, the app has no such procedure`),
			...[...Object.keys(NOT_FOR_CONNECTED_APPS), ...Object.keys(NOT_YET)]
				.filter((path) =>
					path.endsWith(".*") ? !routers.has(path.slice(0, -2)) : !known.has(path),
				)
				.map((path) => `${path}: listed here, gone from the app`),
		];
		expect(gone).toEqual([]);
	});

	it("has looked at every field of every procedure a tool wraps", async () => {
		const wrapped = wrappedProcedures();
		const surface: Record<string, { input: string[]; output: string[] }> = {};
		for (const { path, input, output } of await proceduresOf()) {
			if (!wrapped.has(path)) continue;
			surface[path] = {
				input: fieldsOf(input, "input"),
				output: fieldsOf(output, "output"),
			};
		}
		await expect(JSON.stringify(surface, null, "\t")).toMatchFileSnapshot(
			"./mcp_surface.snapshot.txt",
			"A procedure a connected app's tool wraps changed its fields. Check the tool in modules/user_mcp/tools (its arguments, its description, the words an AI reads), then run `yarn workspace @connected-repo/backend test:contract -u`.",
		);
	});
});
