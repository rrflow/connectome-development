/*
 * The Explorer's and inspector's pure parts: how a JSON edit becomes the
 * contract's typed mutations, which columns a row table shows and how it
 * sorts, a geo row's shape, and the reads they send.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
	cellValue,
	sortRows,
	tableColumns,
	withLocation,
} from "../src/components/DataTable/columns.ts";
import { degreesText, geoJsonOf, geoShapeOf } from "../src/components/GeographyMap/shape.ts";
import { clampPage, pageCountOf } from "../src/components/Pagination/page.ts";
import { exportRow, exportText } from "../src/features/explorer/services/table-export.ts";
import { parseFile, planImport } from "../src/features/runtime/import/plan.ts";
import {
	declaredProperties,
	editableProperties,
	generateId,
	putRelation,
	relationEnds,
	retire,
	typedProperties,
	writeFamily,
} from "../src/rrflow/client/mutations.ts";
import { endpointQuery } from "../src/rrflow/client/references.ts";
import {
	orderFields,
	readCount,
	tableCountQuery,
	tablePageQuery,
	tableRowsQuery,
} from "../src/rrflow/client/row-query.ts";
import { isCanonicalId } from "../src/rrflow/model.ts";

const row = (identity, typed, values = {}) => ({ identity, typed, values });
const text = (value) => ({ type: "string", value });

test("a property takes the type the schema declares, then the type it holds, then its JSON's", () => {
	const typed = typedProperties(
		{ count: 3, delta: -2, ratio: 1.5, title: "Ada", seen: 7, tags: ["a"], note: null },
		{
			count: { value_type: "integer", required: true },
			ratio: { value_type: "decimal" },
			title: { value_type: "string", required: true },
			note: { value_type: "string" },
		},
		{ seen: { type: "integer", value: "1" } },
	);
	assert.deepEqual(typed.count, { type: "integer", value: 3 });
	assert.deepEqual(typed.delta, { type: "integer", value: -2 });
	assert.deepEqual(typed.ratio, { type: "decimal", value: "1.5" });
	assert.deepEqual(typed.title, { type: "string", value: "Ada" });
	assert.deepEqual(typed.seen, { type: "integer", value: 7 });
	assert.deepEqual(typed.tags, { type: "list", value: [{ type: "string", value: "a" }] });
	assert.deepEqual(typed.note, { type: "null" });
});

test("a value the declared type cannot hold is refused with the property's name", () => {
	assert.throws(
		() => typedProperties({ title: 5 }, { title: { value_type: "string", required: true } }),
		/title must be text; it is the number 5/,
	);
	assert.throws(
		() => typedProperties({ count: "x" }, { count: { value_type: "unsigned" } }),
		/count: /,
	);
	assert.throws(
		() => typedProperties({ title: null }, { title: { value_type: "string", required: true } }),
		/title must be text; it is null/,
	);
});

test("only records and relations are written by hand, and an edit leaves the built-ins out", () => {
	assert.equal(writeFamily("relational"), "record");
	assert.equal(writeFamily("graph_relation"), "relation");
	assert.equal(writeFamily("vector"), null);
	assert.equal(writeFamily("event"), null);
	const relation = row(
		"relation:links_to:a--b",
		{
			id: text("a--b"),
			kind: text("links_to"),
			from_kind: text("document"),
			from_id: text("a"),
			to_kind: text("document"),
			to_id: text("b"),
			valid_from: { type: "unsigned", value: "1" },
			weight: { type: "decimal", value: "0.5" },
		},
		{},
	);
	assert.deepEqual(editableProperties(relation, "relation"), { weight: "0.5" });
});

test("a generated id is canonical and in creation order", () => {
	const first = generateId(1_000, () => 0.5);
	const later = generateId(2_000_000, () => 0.5);
	assert.ok(isCanonicalId(first));
	assert.ok(first < later);
});

test("writes are the contract's mutations", () => {
	assert.deepEqual(retire("relational", { kind: "document", id: "a1" }, 9), {
		mutation: "retire_data",
		model: "relational",
		target: { identity: "reference", reference: { kind: "document", id: "a1" } },
		effective_at: 9,
	});
	assert.deepEqual(
		putRelation(
			{ kind: "links_to", id: "x" },
			{ kind: "document", id: "a" },
			{ kind: "document", id: "b" },
			{},
			5,
		).from,
		{ kind: "document", id: "a" },
	);
});

test("the schema's declarations are read per family", () => {
	const table = {
		name: "links_to",
		model: "graph_relation",
		properties: {
			relation: {
				from: ["document"],
				to: [],
				properties: { weight: { value_type: "decimal", required: false } },
			},
		},
	};
	assert.deepEqual(relationEnds(table), { from: ["document"], to: [] });
	assert.deepEqual(declaredProperties(table, "relation"), {
		weight: { value_type: "decimal", required: false },
	});
	assert.deepEqual(declaredProperties(undefined, "record"), {});
});

test("a table shows id, then the joined ends, then the rest alphabetically, then valid times", () => {
	const engine = [
		"id",
		"kind",
		"from_kind",
		"from_id",
		"to_kind",
		"to_id",
		"valid_from",
		"valid_to",
		"weight",
		"role",
	];
	const rows = [row("relation:links_to:x", { valid_to: { type: "null" } })];
	assert.deepEqual(tableColumns(engine, rows), [
		"id",
		"from",
		"to",
		"role",
		"weight",
		"valid_from",
	]);
	const ended = [row("relation:links_to:x", { valid_to: { type: "unsigned", value: "9" } })];
	assert.deepEqual(tableColumns(engine, ended).at(-1), "valid_to");
	const geo = [
		"id",
		"kind",
		"subject_kind",
		"subject_id",
		"field",
		"geometry_kind",
		"longitude",
		"latitude",
	];
	assert.deepEqual(tableColumns(geo, []), ["id", "subject", "location", "field"]);
	// The Query view keeps the columns the query projected and adds the place before them.
	assert.deepEqual(withLocation(["identity", "id", "longitude", "latitude", "field"]), [
		"identity",
		"id",
		"location",
		"longitude",
		"latitude",
		"field",
	]);
	const box = [
		"southwest_longitude",
		"southwest_latitude",
		"northeast_longitude",
		"northeast_latitude",
	];
	assert.deepEqual(withLocation(["id", ...box]), ["id", "location", ...box]);
	assert.deepEqual(withLocation(["id", "longitude"]), ["id", "longitude"]);
	assert.deepEqual(withLocation(["id", "location", "longitude", "latitude"]), [
		"id",
		"location",
		"longitude",
		"latitude",
	]);
});

test("rows sort by a column's plain value, missing last, numbers by size", () => {
	const rows = [
		row("record:t:b", { n: { type: "integer", value: "10" } }),
		row("record:t:a", { n: { type: "integer", value: "9" } }),
		row("record:t:c", {}),
	];
	assert.deepEqual(
		sortRows(rows, "n", false).map((entry) => entry.identity),
		["record:t:a", "record:t:b", "record:t:c"],
	);
	assert.deepEqual(
		sortRows(rows, "n", true).map((entry) => entry.identity),
		["record:t:c", "record:t:b", "record:t:a"],
	);
	assert.equal(
		cellValue(row("relation:r:x", {}, { from_kind: "document", from_id: "a" }), "from"),
		"document:a",
	);
});

test("a geo row is a point or a box, drawn longitude first", () => {
	const point = geoShapeOf({ longitude: "-73", latitude: "40" });
	assert.deepEqual(point, { kind: "point", longitude: -73, latitude: 40 });
	assert.deepEqual(geoJsonOf(point), { type: "Point", coordinates: [-73, 40] });
	const box = geoShapeOf({
		longitude: "null",
		southwest_longitude: "1",
		southwest_latitude: "2",
		northeast_longitude: "3",
		northeast_latitude: "4",
	});
	assert.equal(box.kind, "box");
	assert.equal(geoJsonOf(box).coordinates[0].length, 5);
	assert.equal(geoShapeOf({}), null);
});

test("the reads name the table, the filter, the limit and the endpoint", () => {
	assert.equal(
		tableRowsQuery("record", "document", ' title = "Ada" ', 10, 5),
		'FROM record:document AT VALID 5 KNOWN HEAD WHERE title = "Ada" PROJECT * LIMIT 10',
	);
	assert.equal(
		endpointQuery("links_to", "to", { family: "record", kind: "document", id: "a1" }, 50, 7),
		'FROM relation:links_to AT VALID 7 KNOWN HEAD WHERE to_kind = "document" AND to_id = "a1" PROJECT * LIMIT 50',
	);
});

test("the engine counts a table's rows and reads one ordered page of them at one point", () => {
	const at = { validAt: 5, knownAt: 42 };
	assert.equal(
		tableCountQuery("record", "document", ' group = "one" OR title = "Ada" ', {
			validAt: 5,
			knownAt: "HEAD",
		}),
		'FROM record:document AT VALID 5 KNOWN HEAD WHERE group = "one" OR title = "Ada" PROJECT COUNT(*)',
	);
	assert.equal(
		tablePageQuery("record", "document", "", { order: null, limit: 25, offset: 50 }, at),
		"FROM record:document AT VALID 5 KNOWN 42 PROJECT * LIMIT 25 OFFSET 50",
	);
	// Missing values stay last in either direction, as the Explorer always showed them.
	assert.equal(
		tablePageQuery(
			"relation",
			"links_to",
			"weight > 1",
			{ order: { fields: ["from_kind", "from_id"], descending: true }, limit: 10, offset: 0 },
			at,
		),
		"FROM relation:links_to AT VALID 5 KNOWN 42 WHERE weight > 1 PROJECT * ORDER BY from_kind DESC NULLS LAST, from_id DESC NULLS LAST LIMIT 10 OFFSET 0",
	);
	assert.equal(
		tablePageQuery(
			"record",
			"document",
			"",
			{ order: { fields: ["title"], descending: false }, limit: 10, offset: 10 },
			at,
		),
		"FROM record:document AT VALID 5 KNOWN 42 PROJECT * ORDER BY title ASC LIMIT 10 OFFSET 10",
	);
});

test("a page is never below the first, so a read never starts at a negative offset", () => {
	// Before its count arrives a table has no rows; page one must stay page one,
	// or the first read asks the engine for OFFSET -25 and is refused.
	assert.equal(pageCountOf(0, 25), 1);
	assert.equal(clampPage(1, pageCountOf(0, 25)), 1);
	assert.equal(clampPage(0, pageCountOf(8, 25)), 1);
	assert.equal(clampPage(Number.NaN, pageCountOf(8, 25)), 1);
	assert.equal(pageCountOf(26, 25), 2);
	assert.equal(clampPage(5, pageCountOf(26, 25)), 2);
	for (const total of [0, 1, 25, 26]) {
		const page = clampPage(1, pageCountOf(total, 25));
		assert.ok((page - 1) * 25 >= 0, `offset for ${total} rows`);
	}
});

test("a column is ordered by the engine fields behind it, when the engine can order them", () => {
	const declared = { title: "string", rank: "unsigned", score: "decimal", tags: "list" };
	assert.deepEqual(orderFields("title", "record", declared), ["title"]);
	assert.deepEqual(orderFields("rank", "record", declared), ["rank"]);
	assert.deepEqual(orderFields("id", "record", declared), ["id"]);
	assert.deepEqual(orderFields("valid_from", "record", declared), ["valid_from"]);
	// A decimal is text to the engine and a list has no order; neither is offered.
	assert.equal(orderFields("score", "record", declared), null);
	assert.equal(orderFields("tags", "record", declared), null);
	// A property the schema does not declare has no type to order by.
	assert.equal(orderFields("note", "record", declared), null);
	assert.deepEqual(orderFields("from", "relation", {}), ["from_kind", "from_id"]);
	assert.deepEqual(orderFields("subject", "event", {}), ["subject_kind", "subject_id"]);
	assert.deepEqual(orderFields("id", "event", {}), ["cursor"]);
	assert.equal(orderFields("location", "geo", {}), null);
});

test("a point reads in degrees, minutes and seconds, whole numbers included", () => {
	assert.equal(degreesText({ latitude: 40, longitude: -73 }), `40° 00' 00.0" N, 73° 00' 00.0" W`);
	assert.equal(
		degreesText({ latitude: 51.5072, longitude: -0.1276 }),
		`51° 30' 25.9" N, 0° 07' 39.4" W`,
	);
	assert.equal(degreesText({ latitude: 0, longitude: 0 }), "0° N, 0° E (Null Island)");
});

test("the count is read from the engine's typed total, never guessed", () => {
	const view = (rows) => ({ rows });
	const total = (type, value) => [row("aggregate:all", { count: { type, value } })];
	assert.equal(readCount(view(total("unsigned", "2500"))), 2500);
	assert.equal(readCount(view(total("integer", "0"))), 0);
	assert.equal(readCount(view(total("string", "2500"))), undefined);
	assert.equal(readCount(view(total("unsigned", "99999999999999999999"))), undefined);
	assert.equal(readCount(view([])), undefined);
});

// A row exactly as the live RRD returned it on 2026-12-08 (record:item).
const liveRow = {
	identity: "record:item:i00000",
	values: {},
	typed: {
		id: { type: "string", value: "i00000" },
		kind: { type: "string", value: "item" },
		n: { type: "integer", value: "0" },
		tag: { type: "string", value: "even" },
		valid_from: { type: "unsigned", value: "1796690921494" },
		valid_to: { type: "null" },
	},
};

test("an exported record keeps its id and properties and drops the engine's own fields", () => {
	assert.deepEqual(exportRow(liveRow, "record"), { id: "i00000", n: 0, tag: "even" });
	const relation = {
		identity: "relation:cites:c1",
		values: {},
		typed: {
			id: text("c1"),
			kind: text("cites"),
			from_kind: text("note"),
			from_id: text("n1"),
			to_kind: text("note"),
			to_id: text("n2"),
			weight: { type: "decimal", value: "0.5" },
			valid_from: { type: "unsigned", value: "1" },
			valid_to: { type: "null" },
		},
	};
	assert.deepEqual(Object.keys(exportRow(relation, "relation")), [
		"id",
		"from_id",
		"to_id",
		"weight",
	]);
});

test("every export format reads back through the Import rows plan as the same writes", () => {
	const second = {
		...liveRow,
		identity: "record:item:i00001",
		typed: {
			...liveRow.typed,
			id: text("i00001"),
			n: { type: "integer", value: "1" },
			tag: text('a,b "q"'),
		},
	};
	const rows = [liveRow, second].map((row) => exportRow(row, "record"));
	const mapping = {
		kind: "item",
		family: "record",
		idColumn: "id",
		properties: { n: "integer", tag: "string" },
		validFrom: 5,
		skipEmpty: true,
	};
	const expected = [
		{ id: "i00000", n: { type: "integer", value: 0 }, tag: text("even") },
		{ id: "i00001", n: { type: "integer", value: 1 }, tag: text('a,b "q"') },
	];
	for (const format of ["ndjson", "json", "csv"]) {
		const parsed = parseFile(exportText(rows, format), format);
		assert.deepEqual(parsed.errors, [], format);
		const plan = planImport(parsed.rows, mapping);
		assert.deepEqual(plan.refused, [], format);
		const written = plan.changes.flatMap((change) => change.mutations);
		assert.deepEqual(
			written.map((mutation) => ({
				id: mutation.reference.id,
				n: mutation.properties.n,
				tag: mutation.properties.tag,
			})),
			expected,
			format,
		);
	}
});
