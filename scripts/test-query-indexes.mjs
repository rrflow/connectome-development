/**
 * The Explorer's index markers: which columns a query index covers, read from
 * the definition query the engine lists.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
	indexDefinition,
	indexedColumns,
	indexHint,
	tableIndexes,
} from "../src/rrflow/client/query-indexes.ts";

const listed = [
	{
		index_id: "note_title",
		kind: "scalar",
		state: "ready",
		definition_query: "FROM record:note AT VALID 100 KNOWN HEAD PROJECT title",
	},
	{
		index_id: "note_open",
		kind: "materialized_view",
		state: "building",
		definition_query:
			'FROM record:note AT VALID 100 KNOWN HEAD WHERE status = "open" AND rank > 2 PROJECT status, title',
	},
	{
		index_id: "note_count",
		kind: "count",
		state: "ready",
		definition_query: "FROM record:note AT VALID 100 KNOWN HEAD PROJECT *",
	},
	{
		index_id: "cites_weight",
		kind: "scalar",
		state: "ready",
		definition_query: "FROM relation:cites AT VALID 1 KNOWN HEAD PROJECT weight",
	},
	{
		index_id: "other",
		kind: "scalar",
		state: "ready",
		definition_query: "FROM record:notes AT VALID 1 KNOWN HEAD PROJECT title",
	},
];

test("a definition's source, fields and WHERE are read from the engine's canonical text", () => {
	assert.deepEqual(indexDefinition(listed[1].definition_query), {
		family: "record",
		kind: "note",
		fields: ["status", "title"],
		where: 'status = "open" AND rank > 2',
	});
	assert.deepEqual(indexDefinition(listed[2].definition_query)?.fields, []);
	assert.equal(indexDefinition("not a query"), null);
});

test("each column of one table lists the indexes that cover it", () => {
	const columns = indexedColumns(listed, "record", "note");
	assert.deepEqual([...columns.keys()].sort(), ["status", "title"]);
	assert.deepEqual(
		columns.get("title").map((index) => index.id),
		["note_title", "note_open"],
	);
	assert.deepEqual([...indexedColumns(listed, "relation", "cites").keys()], ["weight"]);
	assert.equal(indexedColumns(listed, "record", "cites").size, 0);
	assert.equal(
		indexHint(columns.get("status")),
		'note_open (materialized view, building) where status = "open" AND rank > 2',
	);
});

test("a table's definition lists every index over it, count indexes included", () => {
	const built = listed.map((index, position) => ({
		...index,
		generation: position + 1,
		artifact_rows: index.state === "ready" ? 3 : null,
	}));
	const indexes = tableIndexes(built, "record", "note");
	assert.deepEqual(
		indexes.map((index) => [index.id, index.fields, index.where, index.rows]),
		[
			["note_title", ["title"], null, 3],
			["note_open", ["status", "title"], 'status = "open" AND rank > 2', null],
			["note_count", [], null, 3],
		],
	);
	assert.deepEqual(
		tableIndexes(built, "relation", "cites").map((index) => index.id),
		["cites_weight"],
	);
	assert.deepEqual(tableIndexes(built, "record", "missing"), []);
});
