#!/usr/bin/env node
// Renders docs/inherited-capability-parity.md from its JSON owner, so the
// counts, the per-area table and each status section cannot drift from the
// rows. The prose above "## Totals" is kept as written.
//
//   node scripts/render-capability-parity.mjs          rewrite the Markdown
//   node scripts/render-capability-parity.mjs --check  fail if it is stale
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const JSON_PATH = "docs/inherited-capability-parity.json";
const MD_PATH = "docs/inherited-capability-parity.md";

const STATUSES = [
	["native", "Native", "the native client already does it, equal or better"],
	["partial", "Partial", "part is native; the stated part is not"],
	[
		"engine has it, no native UI",
		"Engine has it, no native UI",
		"an engine operation exists; no native screen uses it",
	],
	[
		"engine cannot do it",
		"Engine cannot do it",
		"the engine has no operation or language support for it",
	],
	["missing", "Missing", "neither side has it"],
	[
		"not applicable",
		"Not applicable",
		"an inherited-database concept with no meaning in RRFlow; the row says what meets the need",
	],
];

const AREAS = [
	["query-studio", "Query studio"],
	["explorer-records", "Explorer and records"],
	["designer-schema", "Designer and schema"],
	["auth-admin", "Authentication and access"],
	["params-functions-graphql", "Parameters, functions and GraphQL"],
	["migration-docs", "Migration and documentation"],
	["connection-layer", "Connection layer"],
	["sandbox-mini-importexport", "Sandbox, embed, import and export"],
	["config-model-constants", "Configuration model and constants"],
	["value-model-ql-utils", "Value model and query utilities"],
	["monitor", "Monitor"],
];

export function renderParity(data, header) {
	const known = new Set(STATUSES.map(([key]) => key));
	const areas = new Set(AREAS.map(([key]) => key));
	for (const row of data.capabilities) {
		if (!known.has(row.status)) throw new Error(`${row.name}: unknown status ${row.status}`);
		if (!areas.has(row.area)) throw new Error(`${row.name}: unknown area ${row.area}`);
	}
	const count = (rows, status) => rows.filter((row) => row.status === status).length;
	const out = [
		header.trimEnd(),
		"",
		"## Totals",
		"",
		`${data.capabilities.length} capabilities.`,
		"",
	];
	out.push("| Status | Count | Meaning |", "|---|---|---|");
	for (const [key, , meaning] of STATUSES) {
		out.push(`| ${key} | ${count(data.capabilities, key)} | ${meaning} |`);
	}
	out.push("", "## By area", "");
	out.push(`| Area | ${STATUSES.map(([key]) => key).join(" | ")} |`);
	out.push(`|---|${STATUSES.map(() => "---").join("|")}|`);
	for (const [area, title] of AREAS) {
		const rows = data.capabilities.filter((row) => row.area === area);
		out.push(`| ${title} | ${STATUSES.map(([key]) => count(rows, key)).join(" | ")} |`);
	}
	for (const [area, title] of AREAS) {
		out.push("", `## ${title}`);
		const rows = data.capabilities.filter((row) => row.area === area);
		for (const [key, heading] of STATUSES) {
			const inStatus = rows.filter((row) => row.status === key);
			if (inStatus.length === 0) continue;
			out.push("", `### ${heading} (${inStatus.length})`, "");
			for (const row of inStatus) {
				out.push(`- **${row.name}.** ${row.what}`);
				out.push(`  - Native: ${row.native}`);
				out.push(`  - Gap: ${row.gap}`);
				if (row.skeptic) out.push(`  - Second reader: ${row.skeptic}`);
			}
		}
	}
	out.push("", "## Missed by the ten readers", "", "### Capabilities", "");
	for (const missed of data.missedCapabilities) {
		out.push(`- **${missed.name}** (${missed.where}): ${missed.why}`);
	}
	out.push("", "### Files no area read", "");
	for (const file of data.filesNoAreaRead) out.push(`- \`${file}\``);
	return `${out.join("\n")}\n`;
}

/** A path under one of this repository's own folders, as a row cites it. */
const REPO_PATH = /\b(?:src|src-tauri|scripts|tests|docs|tools)\/[\w./$~-]*\w\.\w+/g;
/** A TypeScript file named bare or by the end of its path, as a row cites it. */
const FILE_NAME = /(?<![\w./$-])(?:[\w$-]+\/)*[\w-]+(?:\.[\w-]+)*\.tsx?\b/g;

/**
 * The files a row's native or gap text names that this repository does not
 * hold, so a claim cannot keep citing code that was removed. The second
 * reader's note is dated history and is not checked.
 *
 * @param data The ledger.
 * @param files Every tracked path in this repository.
 */
export function missingPaths(data, files) {
	const names = new Set(files.map((file) => file.slice(file.lastIndexOf("/") + 1)));
	const held = new Set(files);
	const out = [];
	for (const row of data.capabilities) {
		const text = `${row.native} ${row.gap}`;
		const missing = new Set();
		for (const path of text.match(REPO_PATH) ?? []) {
			// A Rust path outside src-tauri is the engine's (crate-relative), not this repository's.
			if (path.endsWith(".rs") && !path.startsWith("src-tauri/")) continue;
			if (!held.has(path) && !files.some((file) => file.startsWith(`${path}/`)))
				missing.add(path);
		}
		for (const name of text.match(FILE_NAME) ?? []) {
			if (/^(?:src|src-tauri|scripts|tests|docs|tools)\//.test(name)) continue;
			const found = name.includes("/")
				? files.some((file) => file.endsWith(`/${name}`))
				: names.has(name);
			if (!found) missing.add(name);
		}
		if (missing.size > 0) out.push({ name: row.name, missing: [...missing] });
	}
	return out;
}

const isMain = process.argv[1]?.endsWith("render-capability-parity.mjs");
if (isMain) {
	const data = JSON.parse(readFileSync(JSON_PATH, "utf8"));
	const current = readFileSync(MD_PATH, "utf8");
	const header = current.slice(0, current.indexOf("\n## Totals"));
	const next = renderParity(data, header);
	if (process.argv.includes("--check")) {
		const files = execFileSync("git", ["ls-files"], { encoding: "utf8" }).split("\n");
		const stale = missingPaths(data, files);
		for (const row of stale) {
			console.error(
				`${row.name}: cites ${row.missing.join(", ")}, which this repository does not hold`,
			);
		}
		if (stale.length > 0) process.exit(1);
		if (next !== current) {
			console.error(`${MD_PATH} is stale: run node scripts/render-capability-parity.mjs`);
			process.exit(1);
		}
	} else {
		writeFileSync(MD_PATH, next);
	}
}
