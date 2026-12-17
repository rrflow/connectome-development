/** Where the parts of a text that start folded open (src/editor/core/folding.ts). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { openersAt } from "../src/editor/core/folding.ts";

const opened = (text, depth) => openersAt(text, depth).map((at) => text.slice(at, at + 4));

test("each object or list at the depth asked for is found, and no other", () => {
	const text = '{"a":[1,[2]],"b":{"c":{}}}';
	assert.deepEqual(opened(text, 1), ['{"a"']);
	assert.deepEqual(opened(text, 2), ["[1,[", '{"c"']);
	assert.deepEqual(opened(text, 3), ["[2]]", "{}}}"]);
	assert.deepEqual(opened(text, 4), []);
});

test("brackets in quotes open nothing, also after an escaped quote", () => {
	assert.deepEqual(opened('["[{", "\\"[", {"x":1}]', 2), ['{"x"']);
	assert.deepEqual(opened('"never closed [', 1), []);
});

test("a bracket closed too often does not lose count", () => {
	assert.deepEqual(opened("]] [1]", 1), ["[1]"]);
});
