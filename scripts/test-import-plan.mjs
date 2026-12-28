/**
 * The importer's reading of a file and its plan of writes: which rows become
 * which typed mutations, which rows are refused here and why, and how the
 * writes are cut into changes.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
	cellValue,
	formatOf,
	mappingProblems,
	parseFile,
	planImport,
	propertyName,
	suggestTypes,
} from "../src/features/knowledge/import/plan.ts";
import { runImport } from "../src/features/knowledge/import/run.ts";

const mapping = {
	kind: "note",
	family: "record",
	idColumn: "id",
	properties: { title: "string", stars: "unsigned", score: "decimal", tags: "list" },
	validFrom: 100,
	skipEmpty: true,
};

test("the file name picks the format", () => {
	assert.equal(formatOf("rows.CSV"), "csv");
	assert.equal(formatOf("rows.json"), "json");
	assert.equal(formatOf("rows.ndjson"), "ndjson");
	assert.equal(formatOf("rows.jsonl"), "ndjson");
});

test("CSV, JSON and NDJSON read into rows and columns", () => {
	const csv = parseFile('id,title\nalpha,"One, two"\nbeta,Three\n', "csv");
	assert.deepEqual(csv.columns, ["id", "title"]);
	assert.deepEqual(csv.rows[0], { id: "alpha", title: "One, two" });
	assert.deepEqual(csv.errors, []);
	const json = parseFile('[{"id":"a","n":1},{"id":"b","x":true},3]', "json");
	assert.deepEqual(json.columns, ["id", "n", "x"]);
	assert.equal(json.rows.length, 2);
	assert.deepEqual(json.errors, ["Row 3: not a JSON object"]);
	const nd = parseFile('{"id":"a"}\n\nnot json\n{"id":"b"}\n', "ndjson");
	assert.equal(nd.rows.length, 2);
	assert.match(nd.errors[0], /^Line 3: not valid JSON/);
	assert.deepEqual(parseFile('{"id":"solo"}', "json").rows, [{ id: "solo" }]);
	assert.deepEqual(parseFile("7", "json").errors, ["Row 1: not a JSON object"]);
});

test("cells take the declared type, from text or from JSON", () => {
	assert.deepEqual(cellValue("42", "unsigned"), { type: "unsigned", value: 42 });
	assert.deepEqual(cellValue(42, "integer"), { type: "integer", value: 42 });
	assert.deepEqual(cellValue("1.50", "decimal"), { type: "decimal", value: "1.50" });
	assert.deepEqual(cellValue('["a",1]', "list"), {
		type: "list",
		value: [
			{ type: "string", value: "a" },
			{ type: "unsigned", value: 1 },
		],
	});
	assert.deepEqual(cellValue({ k: "v" }, "map"), {
		type: "map",
		value: { k: { type: "string", value: "v" } },
	});
	assert.throws(() => cellValue("x", "unsigned"), /whole digits/);
	assert.throws(() => cellValue("not json", "map"), /must hold JSON/);
	assert.throws(() => cellValue("text", "bool"), /true or false/);
});

test("CSV without headers, and with a chosen delimiter", () => {
	const bare = parseFile("alpha;One\nbeta;Two\n", "csv", { headers: false, delimiter: ";" });
	assert.deepEqual(bare.columns, ["column_1", "column_2"]);
	assert.deepEqual(bare.rows[1], { column_1: "beta", column_2: "Two" });
	assert.deepEqual(bare.errors, []);
	const tabbed = parseFile("id\ttitle\na\tx, y\n", "csv", { headers: true, delimiter: "\\t" });
	assert.deepEqual(tabbed.rows, [{ id: "a", title: "x, y" }]);
	// A comma delimiter keeps semicolons inside cells.
	const commas = parseFile("id,title\na,x;y\n", "csv", { headers: true, delimiter: "," });
	assert.deepEqual(commas.rows, [{ id: "a", title: "x;y" }]);
	// Detected when left empty, as before.
	assert.deepEqual(parseFile("id;title\na;b\n", "csv").rows, [{ id: "a", title: "b" }]);
});

test("columns are written under the property name chosen for them", () => {
	const renamed = {
		...mapping,
		idColumn: "column_1",
		properties: { column_2: "string", column_3: "unsigned" },
		names: { column_2: "title", column_3: " stars " },
	};
	assert.equal(propertyName(renamed, "column_3"), "stars");
	assert.equal(propertyName(renamed, "other"), "other");
	assert.deepEqual(mappingProblems(renamed), []);
	const plan = planImport([{ column_1: "a", column_2: "One", column_3: "2" }], renamed);
	assert.deepEqual(plan.changes[0].mutations[0].properties, {
		title: { type: "string", value: "One" },
		stars: { type: "unsigned", value: 2 },
	});
	const clash = { ...renamed, names: { column_2: "title", column_3: "title" } };
	assert.deepEqual(mappingProblems(clash), [
		'Columns column_2, column_3 are all written as "title".',
	]);
	// A blank name keeps the column's own name.
	assert.equal(propertyName({ names: { column_2: "  " } }, "column_2"), "column_2");
});

test("rows become put_record writes; bad rows are refused with the reason", () => {
	const rows = [
		{ id: "alpha", title: "A", stars: "3", score: "", tags: '["x"]' },
		{ id: "Bad Id", title: "B" },
		{ id: "", title: "C" },
		{ id: "gamma", stars: "-1" },
		{ id: "alpha", title: "again" },
		{ id: "delta", title: "D", extra: "not mapped" },
	];
	const plan = planImport(rows, mapping);
	assert.equal(plan.changes.length, 1);
	assert.deepEqual(plan.changes[0].rows, [1, 6]);
	assert.deepEqual(plan.changes[0].mutations[0], {
		mutation: "put_record",
		reference: { kind: "note", id: "alpha" },
		valid_from: 100,
		properties: {
			title: { type: "string", value: "A" },
			stars: { type: "unsigned", value: 3 },
			tags: { type: "list", value: [{ type: "string", value: "x" }] },
		},
	});
	assert.deepEqual(plan.changes[0].mutations[1].properties, {
		title: { type: "string", value: "D" },
	});
	assert.deepEqual(
		plan.refused.map((refusal) => refusal.row),
		[2, 3, 4, 5],
	);
	assert.match(plan.refused[0].reason, /is not a canonical id/);
	assert.match(plan.refused[1].reason, /no id in column "id"/);
	assert.match(plan.refused[2].reason, /^"stars": /);
	assert.equal(plan.refused[3].reason, 'id "alpha" repeats row 1');
});

test("relation rows name both ends", () => {
	const plan = planImport(
		[
			{ id: "c1", src: "alpha", dst: "beta", weight: "0.5" },
			{ id: "c2", src: "alpha", dst: "" },
		],
		{
			kind: "cites",
			family: "relation",
			idColumn: "id",
			from: { kind: "note", column: "src" },
			to: { kind: "note", column: "dst" },
			properties: { weight: "decimal" },
			validFrom: 7,
			skipEmpty: true,
		},
	);
	assert.deepEqual(plan.changes[0].mutations, [
		{
			mutation: "put_relation",
			reference: { kind: "cites", id: "c1" },
			from: { kind: "note", id: "alpha" },
			to: { kind: "note", id: "beta" },
			valid_from: 7,
			properties: { weight: { type: "decimal", value: "0.5" } },
		},
	]);
	assert.deepEqual(plan.refused, [{ row: 2, reason: 'to id "" is not a canonical id' }]);
});

test("writes are cut into changes of the batch size, never past the engine's limit", () => {
	const rows = Array.from({ length: 5 }, (_, index) => ({ id: `r${index}` }));
	const plan = planImport(rows, { ...mapping, properties: {} }, 2);
	assert.deepEqual(
		plan.changes.map((change) => change.rows),
		[[1, 2], [3, 4], [5]],
	);
	const capped = planImport(rows, { ...mapping, properties: {} }, 100000);
	assert.equal(capped.changes.length, 1);
});

test("types come from the schema, else from the first row's JSON", () => {
	assert.deepEqual(
		suggestTypes(
			["id", "title", "n", "ok"],
			{ title: { value_type: "string" } },
			{
				id: "a",
				title: 1,
				n: 3,
				ok: true,
			},
		),
		{ id: "string", title: "string", n: "unsigned", ok: "bool" },
	);
});

/** A stand-in engine that refuses any change holding a refused id. */
function engine(refusedIds) {
	const calls = [];
	let cursor = 0;
	return {
		calls,
		sender: {
			async previewChange(mutations) {
				calls.push(mutations.map((mutation) => mutation.reference.id));
				return { mutations };
			},
			async commitChange(preview) {
				const bad = preview.mutations.find((mutation) =>
					refusedIds.has(mutation.reference.id),
				);
				if (bad) throw new Error(`${bad.reference.id} is refused`);
				cursor += 1;
				return { last_runtime_cursor: cursor };
			},
			async discardChange() {},
			describe: (failure) => failure.message,
		},
	};
}

test("a refused change is retried row by row, so good rows land and each refusal names its row", async () => {
	const rows = ["a", "b", "c", "d", "e"].map((id) => ({ id }));
	const plan = planImport(rows, { ...mapping, properties: {} }, 2);
	const { calls, sender } = engine(new Set(["c"]));
	const steps = [];
	const outcome = await runImport(plan, sender, (done, total) => steps.push(`${done}/${total}`));
	assert.deepEqual(calls, [["a", "b"], ["c", "d"], ["c"], ["d"], ["e"]]);
	assert.deepEqual(outcome, {
		committedRows: 4,
		committedChanges: 3,
		lastCursor: 3,
		refused: [{ row: 3, reason: "c is refused" }],
	});
	assert.deepEqual(steps, ["1/3", "2/3", "3/3"]);
});
