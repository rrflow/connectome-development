/**
 * The parity ledger may not cite code this repository no longer holds: a row
 * that names a removed file describes a screen nobody can open.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { missingPaths } from "./render-capability-parity.mjs";

const files = ["src/features/query/components/QueryPane.tsx", "src/rrflow/model.ts"];
const row = (native, gap = "None.") => ({ name: "Row", native, gap, skeptic: "query-lab.tsx" });

test("a row citing held files passes", () => {
	const data = {
		capabilities: [row("src/features/query/components/QueryPane.tsx and model.ts")],
	};
	assert.deepEqual(missingPaths(data, files), []);
});

test("a removed path or file name is reported, a folder or engine path is not", () => {
	const data = {
		capabilities: [
			row(
				"src/features/runtime/query-lab/query-lab.tsx; src/features/query; src/engine/security.rs",
				"Wire it in table-rows.tsx and components/inspector.tsx, beside query/components/QueryPane.tsx.",
			),
		],
	};
	assert.deepEqual(missingPaths(data, files), [
		{
			name: "Row",
			missing: [
				"src/features/runtime/query-lab/query-lab.tsx",
				"table-rows.tsx",
				"components/inspector.tsx",
			],
		},
	]);
});
