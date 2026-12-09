/**
 * The Explorer's index markers: which columns a query index covers, read from
 * the definition query the engine lists.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
	indexableFields,
	indexDefinition,
	indexDefinitionText,
	indexedColumns,
	indexHint,
	suggestedIndexName,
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

test("the designer writes a definition the reader reads back", () => {
	const words = indexDefinitionText(
		"record",
		"document",
		{ kind: "bm25", fields: ["title"], where: "" },
		1700,
	);
	assert.equal(words, "FROM record:document AT VALID 1700 KNOWN HEAD PROJECT title");
	assert.deepEqual(indexDefinition(words), {
		family: "record",
		kind: "document",
		fields: ["title"],
		where: null,
	});
	const open = indexDefinitionText(
		"record",
		"note",
		{ kind: "scalar", fields: ["status", "title"], where: ' status = "open" ' },
		5,
	);
	assert.equal(
		open,
		'FROM record:note AT VALID 5 KNOWN HEAD WHERE status = "open" PROJECT status, title',
	);
	assert.equal(indexDefinition(open)?.where, 'status = "open"');
	assert.equal(
		indexDefinitionText(
			"relation",
			"cites",
			{ kind: "count", fields: ["ignored"], where: "" },
			9,
		),
		"FROM relation:cites AT VALID 9 KNOWN HEAD PROJECT *",
	);
});

test("a suggested name is one the engine's identifiers accept", () => {
	const accepted = /^[a-z0-9][a-z0-9._-]*$/;
	for (const name of [
		suggestedIndexName("document", { kind: "bm25", fields: ["title"], where: "" }),
		suggestedIndexName("Note", { kind: "scalar", fields: ["Due Date"], where: "" }),
		suggestedIndexName("_x", { kind: "count", fields: [], where: "" }),
	]) {
		assert.match(name, accepted);
	}
	assert.equal(
		suggestedIndexName("document", { kind: "bm25", fields: ["title"], where: "" }),
		"document-title-words",
	);
});

test("an index may cover the fields a table declares", () => {
	assert.deepEqual(
		indexableFields({
			table: null,
			record: { properties: { title: {}, group: {} } },
			relation: null,
			event: null,
		}),
		["group", "title"],
	);
	assert.deepEqual(indexableFields({ relation: { properties: { weight: {} } } }), ["weight"]);
	assert.deepEqual(indexableFields({}), []);
});
