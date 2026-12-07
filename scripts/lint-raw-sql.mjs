#!/usr/bin/env node
/**
 * Raw-SQL guard (ADR-057, from Kosh). Queries are written with Orchid ORM's methods (where, join,
 * select callbacks, aggregates, onConflict, updateFrom…; see
 * https://orchid-orm.netlify.app/guide/). Raw SQL is for what the ORM cannot
 * say (advisory locks, LISTEN/NOTIFY, a column default), and each use carries
 * its reason: a `raw-sql: <why>` comment on its line or in the three lines
 * above it. This fails on any raw SQL without one.
 *
 * Migrations are exempt: they are SQL by nature (ADR-002).
 *
 * Run: `yarn lint:sql` (every file) or `node scripts/lint-raw-sql.mjs <files…>`.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const posix = (p) => p.split(sep).join("/");

const SCAN = ["apps/backend/src"];
const EXT = /\.ts$/;
const EXEMPT = /^apps\/backend\/src\/db\/migrations\/|\.d\.ts$/;

const RAW = [
	// db.$query`…`, db.$queryArrays`…`
	/\$query(Arrays)?\b/,
	// whereSql`…`, orderSql`…`, havingSql`…`, fromSql`…`, findBySql`…`
	/\b(where|whereNot|orWhere|orWhereNot|order|having|from|findBy)Sql\b/,
	// sql`…`, sql<T>`…`, sql({ raw }), sql<T>({ raw })
	/\bsql\s*(<[^>]*>)?\s*(`|\(\s*\{)/,
	// a template literal handed straight to where: .where`…`
	/\.(where|whereNot|orWhere)\s*`/,
	// a driver's own query method given SQL text: client.query("…"), adapter.query(`…`)
	/\.query\s*(<[^>]*>)?\s*\(\s*["'`]/,
];
const REASON = /raw-sql:\s*\S.{5,}/;
const LOOK_BACK = 3;

const walk = (dir) =>
	readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		if (statSync(path).isDirectory()) return name === "node_modules" ? [] : walk(path);
		return EXT.test(name) ? [path] : [];
	});

const given = process.argv.slice(2);
const files = (given.length > 0 ? given.map((f) => join(root, f)) : SCAN.flatMap((d) => walk(join(root, d))))
	.filter((f) => existsSync(f))
	.map((f) => ({ path: f, rel: posix(relative(root, f)) }))
	.filter(({ rel }) => SCAN.some((d) => rel.startsWith(`${d}/`)) && EXT.test(rel) && !EXEMPT.test(rel));

const problems = [];
for (const { path, rel } of files) {
	const lines = readFileSync(path, "utf8").split("\n");
	lines.forEach((line, i) => {
		const code = line.replace(/\/\/.*$/, "");
		if (/^\s*\*/.test(line) || !RAW.some((re) => re.test(code))) return;
		const near = lines.slice(Math.max(0, i - LOOK_BACK), i + 1);
		if (near.some((l) => REASON.test(l))) return;
		problems.push(`${rel}:${i + 1}  ${line.trim().slice(0, 100)}`);
	});
}

if (problems.length > 0) {
	console.error(`Raw SQL without a reason (${problems.length}):\n`);
	for (const p of problems) console.error(`  ${p}`);
	console.error(
		"\nWrite it with Orchid ORM's methods (https://orchid-orm.netlify.app/guide/)." +
			"\nIf the ORM truly cannot say it, put `// raw-sql: <why>` on the line or just above it.",
	);
	process.exit(1);
}
console.log(`Raw-SQL guard: ${files.length} files clean.`);
