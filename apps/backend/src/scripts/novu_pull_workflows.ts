import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { NOVU_CLOUD_API_URL } from "@backend/novu/bridge_sync";
import { novuWorkflows } from "@backend/novu/workflows/index";

/**
 * `yarn workspace @connected-repo/backend novu:pull`: every workflow as one
 * Novu environment has it now (its steps, the values edited in the dashboard,
 * its preferences, who changed it last and when), written to
 * `apps/backend/.novu-pull/<workflowId>.json` (not committed) with a summary.
 * Run it before changing anything in `src/novu/`: the next start with changed
 * workflow code syncs the code over whatever was edited in the dashboard, so
 * those edits are carried into the code first (root rule "Novu workflows",
 * skill `novu-pull`). From MyPropInfo and Kosh b8d1ae1.
 *
 * Reads only the shell's environment (never .env files, whose local key would
 * win over the one you mean): NOVU_SECRET_KEY and NOVU_API_URL. Behind a
 * proxy that adds the key itself (a network secret `Authorization: ApiKey …`
 * for that host), run with NODE_USE_ENV_PROXY=1 and any NOVU_SECRET_KEY.
 */
type Json = Record<string, unknown>;

const isRecord = (value: unknown): value is Json =>
	typeof value === "object" && value !== null && !Array.isArray(value);

/** Novu answers either the body itself or `{ data: body }`. */
const unwrap = (body: unknown): Json => {
	if (isRecord(body) && isRecord(body.data)) return body.data;
	return isRecord(body) ? body : {};
};

const text = (value: unknown): string => (typeof value === "string" ? value : "");

const main = async () => {
	const secretKey = process.env.NOVU_SECRET_KEY;
	if (!secretKey) {
		console.error("Run as: NOVU_SECRET_KEY=<key> NOVU_API_URL=<api> yarn novu:pull");
		process.exit(1);
	}
	const apiUrl = process.env.NOVU_API_URL || NOVU_CLOUD_API_URL;
	const novuGet = async (pathname: string): Promise<Json> => {
		const response = await fetch(new URL(pathname, apiUrl), {
			headers: { accept: "application/json", authorization: `ApiKey ${secretKey}` },
		});
		if (!response.ok) throw new Error(`GET ${pathname}: ${response.status}`);
		return unwrap(await response.json());
	};

	// `yarn novu:pull` runs in apps/backend.
	const outDir = path.resolve(process.cwd(), ".novu-pull");
	mkdirSync(outDir, { recursive: true });
	const listed = await novuGet("/v2/workflows?limit=100&offset=0");
	const summaries = (Array.isArray(listed.workflows) ? listed.workflows : []).filter(isRecord);
	const inCode = new Set(novuWorkflows.map((workflow) => workflow.id));
	console.info(`Novu ${apiUrl}: ${summaries.length} workflows\n`);

	const inNovu = new Set<string>();
	for (const summary of summaries) {
		const workflowId = text(summary.workflowId);
		if (!workflowId) continue;
		inNovu.add(workflowId);
		const workflow = await novuGet(`/v2/workflows/${encodeURIComponent(workflowId)}`);
		writeFileSync(
			path.join(outDir, `${workflowId}.json`),
			`${JSON.stringify(workflow, null, 2)}\n`,
		);
		const steps = (Array.isArray(workflow.steps) ? workflow.steps : []).filter(isRecord);
		const updatedBy = isRecord(workflow.updatedBy)
			? [text(workflow.updatedBy.firstName), text(workflow.updatedBy.lastName)]
					.filter(Boolean)
					.join(" ")
			: "";
		const withControls = steps.filter((step) => {
			const values =
				isRecord(step.controls) && isRecord(step.controls.values)
					? step.controls.values
					: step.controlValues;
			return isRecord(values) && Object.keys(values).length > 0;
		});
		console.info(
			[
				`${workflowId}${inCode.has(workflowId) ? "" : "  (not in code)"}`,
				`  updated ${text(workflow.updatedAt)}${updatedBy ? ` by ${updatedBy}` : ""}; origin ${text(workflow.origin)}`,
				`  steps: ${steps.map((step) => `${text(step.stepId)} (${text(step.type)})`).join(", ")}`,
				withControls.length > 0
					? `  values edited in the dashboard on: ${withControls.map((step) => text(step.stepId)).join(", ")}`
					: "  no values edited in the dashboard",
			].join("\n"),
		);
	}
	for (const id of inCode) if (!inNovu.has(id)) console.info(`${id}  (in code, not in Novu yet)`);
	console.info(`\nFull definitions in ${outDir}`);
};

main().catch((err: unknown) => {
	console.error(err instanceof Error ? err.message : err);
	process.exit(1);
});
