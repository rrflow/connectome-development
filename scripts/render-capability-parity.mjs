#!/usr/bin/env node
// Renders docs/inherited-capability-parity.md from its JSON owner, so the
// counts, the per-area table and each status section cannot drift from the
// rows. The prose above "## Totals" is kept as written.
//
//   node scripts/render-capability-parity.mjs          rewrite the Markdown
//   node scripts/render-capability-parity.mjs --check  fail if it is stale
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

const isMain = process.argv[1]?.endsWith("render-capability-parity.mjs");
if (isMain) {
	const data = JSON.parse(readFileSync(JSON_PATH, "utf8"));
	const current = readFileSync(MD_PATH, "utf8");
	const header = current.slice(0, current.indexOf("\n## Totals"));
	const next = renderParity(data, header);
	if (process.argv.includes("--check")) {
		if (next !== current) {
			console.error(`${MD_PATH} is stale: run node scripts/render-capability-parity.mjs`);
			process.exit(1);
		}
	} else {
		writeFileSync(MD_PATH, next);
	}
}
