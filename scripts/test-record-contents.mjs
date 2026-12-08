/**
 * The record editor's check of its contents against the schema
 * (contentsProblem in src/rrflow/client/mutations.ts). The words are the
 * engine's own; process/record_rules.rs proves the engine refuses the same
 * contents with them on a live engine.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { contentsProblem } from "../src/rrflow/client/mutations.ts";

const note = {
	name: "rule_note",
	model: "document",
	mode: "strict",
	additional_properties: false,
	properties: {
		record: {
			properties: {
				title: { value_type: "string", required: true },
				rank: { value_type: "integer" },
			},
		},
	},
};

test("contents that keep the rules pass", () => {
	assert.equal(contentsProblem({ title: "a", rank: 3 }, note, "record"), null);
	assert.equal(contentsProblem({ title: "a" }, note, "record"), null);
});

test("a missing required property is named as the engine names it", () => {
	assert.equal(
		contentsProblem({ rank: 1 }, note, "record"),
		'record type rule_note is missing required property "title"',
	);
});

test("an undeclared property on a strict table is named", () => {
	assert.equal(
		contentsProblem({ title: "a", colour: "red" }, note, "record"),
		'record type rule_note contains undeclared property "colour"',
	);
	assert.equal(
		contentsProblem(
			{ title: "a", colour: "red" },
			{ ...note, additional_properties: true },
			"record",
		),
		null,
	);
});

test("a value that does not fit its declared type is named", () => {
	const problem = contentsProblem({ title: "a", rank: "first" }, note, "record");
	assert.match(problem ?? "", /^rank[: ]/);
});

test("a schemaless table checks types only", () => {
	const loose = { ...note, mode: "schemaless" };
	assert.equal(contentsProblem({ colour: "red" }, loose, "record"), null);
	assert.notEqual(contentsProblem({ rank: "first" }, loose, "record"), null);
});
