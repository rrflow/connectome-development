/**
 * The database file: which tables it holds, its schema program, its rows as
 * the engine typed them, and the writes a restore sends.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
	chooseDumpTables,
	dumpProgram,
	dumpRow,
	dumpTables,
	dumpText,
	planDumpTable,
	readDump,
	unchosenEnds,
	writeValue,
} from "../src/features/knowledge/dump/database-dump.ts";

const note = {
	name: "note",
	model: "document",
	mode: "strict",
	properties: {
		table: {},
		record: {
			properties: {
				title: { value_type: "string", required: true },
				rank: { value_type: "integer" },
			},
			allow_additional_properties: false,
			unique_properties: ["title"],
		},
	},
	additional_properties: false,
};
const cites = {
	name: "cites",
	model: "graph_relation",
	mode: "strict",
	properties: {
		table: {},
		relation: {
			from: ["note"],
			to: ["note"],
			properties: { weight: { value_type: "decimal" } },
			allow_additional_properties: false,
		},
	},
	additional_properties: false,
};
const loose = {
	name: "loose",
	model: "document",
	mode: "schemaless",
	properties: {},
	additional_properties: true,
};
const seat = {
	name: "rrflow-seat",
	model: "document",
	mode: "strict",
	properties: {},
	additional_properties: false,
};
const series = {
	name: "cpu",
	model: "time_series",
	mode: "strict",
	properties: {},
	additional_properties: false,
};

test("records' tables come before relations', engine tables and unreadable models are left out", () => {
	const { tables, skipped } = dumpTables([cites, seat, series, note, loose]);
	assert.deepEqual(
		tables.map((t) => [t.name, t.family, t.statement]),
		[
			["loose", "record", null],
			["note", "record", "TABLE note document (rank integer, title string REQUIRED UNIQUE)"],
			["cites", "relation", "TABLE cites graph_relation FROM note TO note (weight decimal)"],
		],
	);
	assert.match(tables[0].note, /its mode is schemaless/);
	assert.deepEqual(
		skipped.map((s) => s.name),
		["cpu", "rrflow-seat"],
	);
	assert.equal(
		dumpProgram(tables),
		"BEGIN; TABLE note document (rank integer, title string REQUIRED UNIQUE); TABLE cites graph_relation FROM note TO note (weight decimal); COMMIT;",
	);
	assert.equal(dumpProgram([{ statement: null }]), null);
});

test("a save of chosen tables lists the rest, and names relations missing their ends", () => {
	const plan = dumpTables([cites, seat, note, loose]);
	assert.equal(chooseDumpTables(plan, null), plan);
	const chosen = chooseDumpTables(plan, new Set(["cites", "loose"]));
	assert.deepEqual(
		chosen.tables.map((t) => t.name),
		["loose", "cites"],
	);
	assert.deepEqual(
		chosen.skipped.map((s) => [s.name, s.reason]),
		[
			["rrflow-seat", "the engine creates it"],
			["note", "not chosen for this save"],
		],
	);
	assert.match(dumpProgram(chosen.tables), /^BEGIN; TABLE cites graph_relation FROM note/);
	assert.deepEqual(unchosenEnds([cites, note, loose], new Set(["cites", "loose"])), [
		{ table: "cites", ends: ["note"] },
	]);
	assert.deepEqual(unchosenEnds([cites, note], new Set(["cites", "note"])), []);
	assert.deepEqual(unchosenEnds([cites, note], new Set(["note"])), []);
});

test("a row keeps its id, a relation's ends and every property as typed", () => {
	const typed = {
		id: { type: "string", value: "n1" },
		kind: { type: "string", value: "note" },
		valid_from: { type: "unsigned", value: "5" },
		title: { type: "string", value: "a; b" },
		rank: { type: "integer", value: "-2" },
	};
	assert.deepEqual(dumpRow({ identity: "note:n1", values: {}, typed }, "note", "record"), {
		table: "note",
		id: "n1",
		properties: { title: typed.title, rank: typed.rank },
	});
	const edge = dumpRow(
		{
			identity: "cites:c1",
			values: {},
			typed: {
				id: { type: "string", value: "c1" },
				from_kind: { type: "string", value: "note" },
				from_id: { type: "string", value: "n1" },
				to_kind: { type: "string", value: "note" },
				to_id: { type: "string", value: "n2" },
				weight: { type: "decimal", value: "0.5" },
			},
		},
		"cites",
		"relation",
	);
	assert.deepEqual(edge.from, { kind: "note", id: "n1" });
	assert.deepEqual(edge.to, { kind: "note", id: "n2" });
	assert.deepEqual(Object.keys(edge.properties), ["weight"]);
});

test("values are written back exactly, or refused", () => {
	assert.deepEqual(writeValue({ type: "decimal", value: "0.50" }), {
		type: "decimal",
		value: "0.50",
	});
	assert.deepEqual(writeValue({ type: "integer", value: "-2" }), { type: "integer", value: -2 });
	assert.deepEqual(
		writeValue({
			type: "map",
			value: { a: { type: "list", value: [{ type: "bool", value: true }] } },
		}),
		{ type: "map", value: { a: { type: "list", value: [{ type: "bool", value: true }] } } },
	);
	assert.throws(() => writeValue({ type: "unsigned", value: "18446744073709551615" }), /2\^53/);
});

test("the file reads back, and a restore writes one change per batch", () => {
	const header = {
		format: "rrflow-database-dump",
		version: 1,
		exported_at: 1,
		known_at_cursor: 3,
		schema_revision: 2,
		program: null,
		tables: [],
		skipped: [],
	};
	const rows = [
		{ table: "note", id: "n1", properties: { rank: { type: "integer", value: "1" } } },
		{
			table: "note",
			id: "n2",
			properties: { rank: { type: "unsigned", value: "18446744073709551615" } },
		},
		{
			table: "cites",
			id: "c1",
			from: { kind: "note", id: "n1" },
			to: { kind: "note", id: "n2" },
			properties: {},
		},
	];
	const read = readDump(dumpText(header, rows));
	assert.deepEqual(read.errors, []);
	assert.deepEqual(read.header, header);
	assert.equal(read.rows.get("note").length, 2);
	const plan = planDumpTable(read.rows.get("note"), "record", "note", 10, 1);
	assert.equal(plan.changes.length, 1);
	assert.deepEqual(plan.changes[0].mutations[0], {
		mutation: "put_record",
		reference: { kind: "note", id: "n1" },
		valid_from: 10,
		properties: { rank: { type: "integer", value: 1 } },
	});
	assert.equal(plan.refused[0].row, 2);
	const edges = planDumpTable(read.rows.get("cites"), "relation", "cites", 10);
	assert.equal(edges.changes[0].mutations[0].mutation, "put_relation");
	assert.match(readDump('{"rows":[]}\n').errors[0], /not an RRFlow database dump/);
	assert.match(readDump("").errors[0], /empty/);
});
