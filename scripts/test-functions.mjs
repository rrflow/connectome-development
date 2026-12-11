/*
 * The Functions view's pure parts: names, searching, copies, and reading the
 * shapes and inputs a person types.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
	copyName,
	definitionFile,
	draftChanged,
	draftOf,
	functionIdError,
	matchingFunctions,
	newDraft,
	parseJson,
	parseShape,
	shapeText,
	shapeTextChanged,
} from "../src/features/functions/services/drafts.ts";

const limits = {
	max_input_bytes: 4096,
	max_output_bytes: 4096,
	memory_bytes: 1048576,
	stack_bytes: 65536,
	max_interrupts: 1000,
	max_fuel: 100000,
};
const stored = {
	id: "double",
	revision: 2,
	runtime: "java_script_es2020",
	source: "(input) => input",
	artifact_sha256: "a".repeat(64),
	artifact_bytes: 16,
	input_shape: { shape: "canonical_value_v1" },
	output_shape: { shape: "boolean" },
	limits,
	definition_sha256: "b".repeat(64),
	bound_by: [],
};

test("a name follows the engine's rule for an identifier and is not taken", () => {
	assert.equal(functionIdError("", ["double"]), undefined, "nothing typed is not an error yet");
	assert.equal(functionIdError("double-score.v2_a", []), undefined);
	assert.match(functionIdError("Double", []), /Lowercase/);
	assert.match(functionIdError("-double", []), /Lowercase/);
	assert.match(functionIdError("two words", []), /Lowercase/);
	assert.match(functionIdError("a".repeat(129), []), /Lowercase/);
	assert.equal(functionIdError("a".repeat(128), []), undefined);
	assert.match(functionIdError("double", ["double"]), /already/);
});

test("a search keeps the functions whose name holds every word, in name order", () => {
	const all = [{ id: "score-total" }, { id: "allow-claim" }, { id: "score-average" }];
	assert.deepEqual(
		matchingFunctions(all, "").map((entry) => entry.id),
		["allow-claim", "score-average", "score-total"],
	);
	assert.deepEqual(
		matchingFunctions(all, "  SCORE  av ").map((entry) => entry.id),
		["score-average"],
	);
	assert.deepEqual(matchingFunctions(all, "none"), []);
});

test("a copy gets the first name no function has", () => {
	assert.equal(copyName("double", ["double"]), "double-copy");
	assert.equal(copyName("double", ["double", "double-copy"]), "double-copy-2");
	assert.equal(copyName("double", ["double", "double-copy", "double-copy-2"]), "double-copy-3");
});

test("a shape is read only when it is an object that names its kind", () => {
	assert.deepEqual(parseShape('{"shape": "boolean"}'), { ok: true, value: { shape: "boolean" } });
	assert.equal(parseShape("{").ok, false);
	assert.match(parseShape("[]").error, /object/);
	assert.match(parseShape('"boolean"').error, /object/);
	assert.match(parseShape('{"kind": "boolean"}').error, /"shape"/);
	const list = { shape: "list", items: { shape: "integer" }, max_items: 8 };
	assert.deepEqual(parseShape(shapeText(list)), { ok: true, value: list });
});

test("an input is read as JSON or says why it is not", () => {
	assert.deepEqual(parseJson('{"n": 21}'), { ok: true, value: { n: 21 } });
	assert.deepEqual(parseJson("null"), { ok: true, value: null });
	assert.equal(parseJson("{n: 21}").ok, false);
	assert.ok(parseJson("").error.length > 0);
});

test("a draft is changed only when it differs from the stored function", () => {
	const draft = draftOf(stored);
	assert.equal(draftChanged(draft, stored), false);
	assert.equal(draftChanged({ ...draft, source: "() => 1" }, stored), true);
	assert.equal(draftChanged({ ...draft, limits: { ...limits, max_fuel: 1 } }, stored), true);
	assert.equal(draftChanged(draft, undefined), true, "a function not stored yet is a change");
	assert.equal(draftOf(stored, "double-copy").id, "double-copy");
	const fresh = newDraft("fresh", limits);
	assert.equal(fresh.source, "(input) => input");
	assert.deepEqual(fresh.input_shape, { shape: "canonical_value_v1" });
});

test("the downloaded file holds what is needed to write the function again", () => {
	const file = definitionFile(stored);
	assert.equal(file.name, "double.function.json");
	const read = JSON.parse(file.text);
	assert.equal(read.source, stored.source);
	assert.deepEqual(read.output_shape, stored.output_shape);
	assert.deepEqual(read.limits, limits);
	assert.equal(read.definition_sha256, stored.definition_sha256);
	assert.ok(file.text.endsWith("\n"));
});

test("shape text is a change when it cannot be read or reads as another shape", () => {
	const boolean = { shape: "boolean" };
	assert.equal(
		shapeTextChanged('{"shape":"boolean"}', boolean),
		false,
		"spacing is not a change",
	);
	assert.equal(shapeTextChanged(shapeText(boolean), boolean), false);
	assert.equal(shapeTextChanged('{"shape": "integer"}', boolean), true);
	assert.equal(
		shapeTextChanged('{"kind": "boolean"}', boolean),
		true,
		"unreadable text can be reverted",
	);
	assert.equal(shapeTextChanged(shapeText(boolean), undefined), true, "nothing stored yet");
});
