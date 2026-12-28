/**
 * The table designer's rrflowQL: each statement is checked against the
 * canonical program a live RRD (engine a724c89) returned for the same
 * definition, and each table shape against the schema that RRD then served,
 * reshaped as `rrd_schema` does (`src-tauri/src/rrd.rs`).
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
	draftChanged,
	draftFromTable,
	draftProblems,
	emptyDraft,
	liveRowChecks,
	tableStatement,
} from "../src/features/knowledge/designer/program.ts";
import { dropStatement, programText } from "../src/rrflow/client/schema-program.ts";

/** `note` and `cites` as the live RRD served them after the definition program. */
const note = {
	name: "note",
	model: "document",
	mode: "strict",
	additional_properties: false,
	properties: {
		table: {},
		record: {
			properties: {
				body: { value_type: "string", required: false },
				score: { value_type: "decimal", required: false },
				title: { value_type: "string", required: true },
			},
			allow_additional_properties: true,
			unique_properties: ["title"],
		},
		relation: null,
		event: null,
	},
};
const cites = {
	name: "cites",
	model: "graph_relation",
	mode: "strict",
	additional_properties: false,
	properties: {
		table: {},
		record: null,
		relation: {
			from: ["note"],
			to: ["note"],
			properties: { weight: { value_type: "decimal", required: false } },
			allow_additional_properties: false,
			unique_pair: true,
			max_outgoing: 3,
		},
		event: null,
	},
};

const noteDraft = {
	...emptyDraft(),
	name: "note",
	model: "document",
	fields: [
		{ name: "title", type: "string", required: true, unique: true },
		{ name: "body", type: "string", required: false, unique: false },
		{ name: "score", type: "decimal", required: false, unique: false },
	],
	open: true,
};

test("statements are spelled as the engine spells them back", () => {
	// canonical_program from the live run, statement for statement.
	assert.equal(
		tableStatement(noteDraft),
		"TABLE note document (title string REQUIRED UNIQUE, body string, score decimal) OPEN",
	);
	assert.equal(
		tableStatement({
			...emptyDraft(),
			name: "cites",
			model: "graph_relation",
			from: ["note"],
			to: ["note"],
			fields: [{ name: "weight", type: "decimal", required: false, unique: false }],
			uniquePair: true,
			maxOut: 3,
		}),
		"TABLE cites graph_relation FROM note TO note (weight decimal) UNIQUE PAIR MAX OUT 3",
	);
	assert.equal(dropStatement("draft"), "DROP TABLE draft");
	assert.equal(
		programText([dropStatement("draft")], "COMMIT"),
		"BEGIN; DROP TABLE draft; COMMIT;",
	);
	assert.equal(
		programText(["TABLE y document (a string)"], "CANCEL"),
		"BEGIN; TABLE y document (a string); CANCEL;",
	);
});

test("a relation's ends are sorted and deduplicated like the engine's sets", () => {
	const text = tableStatement({
		...emptyDraft(),
		name: "link",
		model: "graph_relation",
		from: ["zeta", "alpha", "zeta"],
		to: ["beta"],
		maxIn: 2,
	});
	assert.equal(text, "TABLE link graph_relation FROM alpha|zeta TO beta MAX IN 2");
});

test("a served table restates as the same definition", () => {
	const { draft, unsupported } = draftFromTable(note);
	assert.deepEqual(unsupported, []);
	assert.equal(
		tableStatement(draft),
		"TABLE note document (body string, score decimal, title string REQUIRED UNIQUE) OPEN",
	);
	const relation = draftFromTable(cites).draft;
	assert.equal(
		tableStatement(relation),
		"TABLE cites graph_relation FROM note TO note (weight decimal) UNIQUE PAIR MAX OUT 3",
	);
});

test("a table holding a setting TABLE cannot say is not offered for editing", () => {
	const withDelete = structuredClone(cites);
	withDelete.properties.relation.on_delete_to = "cascade";
	assert.deepEqual(draftFromTable(withDelete).unsupported, ["it has a delete rule for its ends"]);
	const checked = structuredClone(note);
	checked.properties.record.properties.score.checks = [{ check: "at_least", value: 0 }];
	assert.deepEqual(draftFromTable(checked).unsupported, ["field score checks its values"]);
	assert.deepEqual(draftFromTable({ ...note, name: "rrflow-memory" }).unsupported, [
		"it belongs to the engine",
	]);
	assert.deepEqual(draftFromTable({ ...note, mode: "schemaless" }).unsupported, [
		"its mode is schemaless",
	]);
});

test("an event table is designed like any other, until it says what its events are about", () => {
	const shape = {
		subject_required: false,
		subject_types: [],
		properties: { title: { value_type: "string", required: true } },
		allow_additional_properties: false,
	};
	const seen = {
		...note,
		name: "seen",
		model: "event",
		properties: { table: {}, record: null, relation: null, event: shape },
	};
	const { draft } = draftFromTable(seen);
	assert.equal(tableStatement(draft), "TABLE seen event (title string REQUIRED)");
	draft.fields[0].unique = true;
	assert.equal(tableStatement(draft), "TABLE seen event (title string REQUIRED)");
	assert.ok(draftProblems(draft)[0].includes("cannot be unique"));
	const about = structuredClone(seen);
	about.properties.event.subject_types = ["note"];
	assert.deepEqual(draftFromTable(about).unsupported, ["it says what its events are about"]);
});

test("problems are found before anything is sent", () => {
	assert.deepEqual(draftProblems(noteDraft), []);
	assert.ok(draftProblems({ ...noteDraft, name: "Note" })[0].includes("canonical id"));
	assert.ok(
		draftProblems({ ...noteDraft, name: "rrflow-x" })[0].includes("belong to the engine"),
	);
	const twice = { ...noteDraft, fields: [...noteDraft.fields, noteDraft.fields[0]] };
	assert.ok(draftProblems(twice).some((problem) => problem.includes("declared twice")));
	const relation = { ...emptyDraft(), name: "cites", model: "graph_relation" };
	assert.equal(draftProblems(relation, ["note"]).length, 2);
	assert.deepEqual(draftProblems({ ...relation, from: ["note"], to: ["note"] }, ["note"]), []);
	assert.ok(
		draftProblems({ ...relation, from: ["note"], to: ["missing"] }, ["note"])[0].includes(
			"does not exist",
		),
	);
	const uniqueEdge = {
		...relation,
		from: ["note"],
		to: ["note"],
		fields: [{ name: "w", type: "decimal", required: false, unique: true }],
	};
	assert.ok(draftProblems(uniqueEdge, ["note"])[0].includes("unique pair"));
	assert.ok(
		draftProblems({ ...relation, from: ["note"], to: ["note"], maxOut: 0 }, [
			"note",
		])[0].includes("at least 1"),
	);
});

test("the changes the engine checks against live rows are named", () => {
	// Each of these was refused by the live RRD while rows held data.
	const before = draftFromTable(note).draft;
	const retyped = {
		...before,
		fields: before.fields.map((f) => (f.name === "title" ? { ...f, type: "integer" } : f)),
	};
	assert.deepEqual(liveRowChecks(before, retyped), ["every title must already be an integer"]);
	const added = {
		...before,
		fields: [
			...before.fields,
			{ name: "added", type: "string", required: true, unique: false },
		],
	};
	assert.deepEqual(liveRowChecks(before, added), [
		"every row needs a value for the new field added",
	]);
	const closed = {
		...before,
		open: false,
		fields: before.fields.filter((f) => f.name !== "body"),
	};
	assert.deepEqual(liveRowChecks(before, closed), [
		"no row may hold body",
		"no row may hold an undeclared field",
	]);
	const unique = {
		...before,
		fields: before.fields.map((f) => (f.name === "body" ? { ...f, unique: true } : f)),
	};
	assert.deepEqual(liveRowChecks(before, unique), ["no two rows may share a body"]);
	assert.deepEqual(liveRowChecks(null, before), []);
});

test("a draft is changed only when its statement differs from what the engine holds", () => {
	const empty = emptyDraft();
	assert.equal(draftChanged(null, empty), false);
	assert.equal(draftChanged(null, { ...empty, name: "note" }), true);
	const held = draftFromTable(note).draft;
	assert.ok(held);
	assert.equal(draftChanged(held, structuredClone(held)), false);
	const reordered = { ...held, fields: [...held.fields] };
	assert.equal(draftChanged(held, reordered), false);
	const retyped = {
		...held,
		fields: held.fields.map((field, at) =>
			at === 0 ? { ...field, required: !field.required } : field,
		),
	};
	assert.equal(draftChanged(held, retyped), true);
	assert.equal(draftChanged(held, { ...held, open: !held.open }), true);
});
