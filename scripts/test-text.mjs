/** The functions every view writes and searches words with (src/shared/lib). */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
	dedent,
	matchesAny,
	matchesWords,
	plural,
	sameWords,
	slugify,
	uniqueName,
} from "../src/shared/lib/text.ts";
import { clamp, newId, optional } from "../src/shared/lib/values.ts";

test("a search finds its words in order, as they are typed", () => {
	assert.ok(matchesWords("op sch", "Open Knowledge: Schema"));
	assert.ok(!matchesWords("sch op", "Open Knowledge: Schema"));
	assert.ok(matchesWords("", "anything"));
	assert.ok(matchesWords("a.b(", "x A.B( y"));
	assert.ok(!matchesWords("a.b", "axb"));
	assert.ok(matchesAny("zebra, doc", "document"));
	assert.ok(!matchesAny(" , ", "document"));
});

test("a typed confirmation ignores case, spacing and accents", () => {
	assert.ok(sameWords("Delete  Été", "deleteete"));
	assert.ok(!sameWords("delete", "deleted"));
});

test("names become addresses, and taken ones are numbered", () => {
	assert.equal(slugify("  Été 2026 -- (final)  "), "ete-2026-final");
	assert.equal(uniqueName("New query", []), "New query");
	assert.equal(uniqueName("New query", ["New query", "New query 2"]), "New query 3");
	assert.equal(plural(1, "query", "queries"), "query");
	assert.equal(plural(0, "row"), "rows");
});

test("source written indented reads flush, and keeps its own indentation", () => {
	assert.equal(dedent("\n\t\tFROM a\n\t\t\tLIMIT 1\n\t"), "FROM a\n\tLIMIT 1");
	assert.equal(dedent("FROM a"), "FROM a");
});

test("an id is nine letters or digits, and they differ", () => {
	const ids = new Set(Array.from({ length: 2000 }, newId));
	assert.equal(ids.size, 2000);
	for (const id of ids) assert.match(id, /^[0-9A-Za-z]{9}$/);
});

test("values are held in range, and lists take what there is", () => {
	assert.equal(clamp(12, 0, 10), 10);
	assert.equal(clamp(-1, 0, 10), 0);
	assert.deepEqual([...optional(false), ...optional(1), ...optional([2, 3])], [1, 2, 3]);
});
