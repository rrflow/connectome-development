/**
 * The Query view's own reading of engine results: which strings name records,
 * how a result becomes a graph, and the starter scripts a new console opens with.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
	connectingQueries,
	expansionQueries,
	MAX_CONNECTING_KINDS,
	resultGraph,
	rowsBetween,
} from "../src/features/query/editor/services/graph.ts";
import { starterTabs } from "../src/features/query/editor/services/starters.ts";
import { parseReference, referenceQuery } from "../src/rrflow/client/references.ts";
import { scan } from "../src/rrflow/ql/scan.ts";
import { readScript } from "../src/rrflow/ql/script.ts";

const row = (identity, values) => ({
	identity,
	values,
	typed: Object.fromEntries(
		Object.entries(values).map(([name, value]) => [name, { type: "string", value }]),
	),
});

test("row identities and record addresses name records; other text does not", () => {
	assert.deepEqual(parseReference("record:document:a"), {
		family: "record",
		kind: "document",
		id: "a",
	});
	assert.deepEqual(parseReference("relation:depends_on:r1"), {
		family: "relation",
		kind: "depends_on",
		id: "r1",
	});
	assert.deepEqual(parseReference("document:a"), { family: "record", kind: "document", id: "a" });
	// The engine escapes ':' and '%' inside a part.
	assert.deepEqual(parseReference("record:document:a%3Ab%25"), {
		family: "record",
		kind: "document",
		id: "a:b%",
	});
	for (const text of [
		"https://example.com",
		"a:b:c:d",
		"hello",
		"9kind:x",
		"document:a b",
		"x:%ZZ",
	]) {
		assert.equal(parseReference(text), null, text);
	}
	assert.match(
		referenceQuery({ family: "record", kind: "document", id: 'a"b' }, 5),
		/^FROM record:document AT VALID 5 KNOWN HEAD WHERE id = "a\\"b" PROJECT \*$/,
	);
});

test("relation and traversal rows are edges; record rows are nodes with their values", () => {
	const graph = resultGraph([
		row("record:document:a", { id: "a", title: "Alpha" }),
		row("record:document:lonely", { id: "lonely" }),
		row("relation:depends_on:r1", {
			id: "r1",
			kind: "depends_on",
			from_kind: "document",
			from_id: "a",
			to_kind: "document",
			to_id: "b",
		}),
		row("traversal:x", {
			depth: "1",
			relation_kind: "cites",
			relation_id: "c1",
			from_kind: "document",
			from_id: "b",
			to_kind: "paper",
			to_id: "p",
			node_kind: "paper",
			node_id: "p",
		}),
	]);
	const nodes = Object.fromEntries(graph.view.nodes.map((node) => [node.id, node]));
	assert.deepEqual(Object.keys(nodes).sort(), [
		"document:a",
		"document:b",
		"document:lonely",
		"paper:p",
	]);
	assert.equal(nodes["document:a"].label, "Alpha");
	assert.equal(nodes["document:a"].properties.title, "Alpha");
	assert.deepEqual(graph.view.edges.map((edge) => [edge.kind, edge.from, edge.to]).sort(), [
		["cites", "document:b", "paper:p"],
		["depends_on", "document:a", "document:b"],
	]);
	assert.deepEqual([...graph.stray], ["document:lonely"]);
});

test("configured labels name a kind's records", () => {
	const graph = resultGraph(
		[row("record:document:a", { id: "a", code: "D-1", title: "Alpha" })],
		{
			document: ["code"],
		},
	);
	assert.equal(graph.view.nodes[0].label, "D-1");
});

test("relations between a result's records are kept, others are not", () => {
	const between = rowsBetween(
		[
			row("relation:r:1", { from_kind: "d", from_id: "a", to_kind: "d", to_id: "b" }),
			row("relation:r:2", { from_kind: "d", from_id: "a", to_kind: "d", to_id: "z" }),
		],
		new Set(["d:a", "d:b"]),
	);
	assert.deepEqual(
		between.map((entry) => entry.identity),
		["relation:r:1"],
	);
	const reads = connectingQueries(
		Array.from({ length: 20 }, (_, index) => `rel${index}`),
		7,
	);
	assert.equal(reads.length, MAX_CONNECTING_KINDS);
	assert.match(reads[0], /^FROM relation:rel0 AT VALID 7 KNOWN HEAD PROJECT \* LIMIT \d+$/);
	assert.deepEqual(expansionQueries({ family: "record", kind: "d", id: "a" }, "r", "BOTH", 7), [
		'FROM traverse:r START d:"a" DIRECTION OUTGOING DEPTH 1 AT VALID 7 KNOWN HEAD PROJECT *',
		'FROM traverse:r START d:"a" DIRECTION INCOMING DEPTH 1 AT VALID 7 KNOWN HEAD PROJECT *',
	]);
});

const SCHEMA = {
	observed_at_unix_ms: 0,
	runtime_cursor: 3,
	schema_revision: 1,
	tables: [
		{ name: "document", model: "relational", mode: "strict" },
		{ name: "depends_on", model: "graph_relation", mode: "strict" },
	],
	models: [],
	graph: {
		valid_at_unix_ms: 0,
		known_at_cursor: 3,
		nodes: [
			{
				id: "document:a",
				kind: "document",
				key: "a",
				label: "Alpha",
				valid_from_unix_ms: 0,
				properties: { title: "Open questions" },
				cluster: 0,
			},
		],
		edges: [{ id: "depends_on:r1", kind: "depends_on", from: "document:a", to: "document:b" }],
		clusters: [],
	},
	sections: [],
};

test("starter scripts read what this engine holds, and only read", () => {
	const tabs = starterTabs(SCHEMA, 1700000000000);
	assert.deepEqual(
		tabs.map((tab) => tab.name),
		["rrflowQL basics", "Graph queries", "Search queries"],
	);
	const queries = tabs.flatMap((tab) => readScript(tab.query).queries.map((query) => query.text));
	assert.ok(queries.length >= 8, `${queries.length} starter queries`);
	for (const query of queries) {
		assert.equal(scan(query).refusal, null, query);
		assert.match(query, /^FROM /, query);
		assert.doesNotMatch(query, /\b(CREATE|UPDATE|DELETE|RELATE|INSERT|MUTATE|BEGIN)\b/, query);
	}
	assert.ok(queries.some((query) => query.includes('START document:"a" DIRECTION OUTGOING')));
	assert.ok(queries.some((query) => query.includes('WHERE title MATCH "Open"')));
	assert.ok(queries.some((query) => query.includes("AT VALID $at")));
	assert.deepEqual(JSON.parse(tabs[0].variables), { at: 1700000000000 });
});

test("an engine with no kinds or relations gets notes, not queries it would refuse", () => {
	const empty = { ...SCHEMA, tables: [], graph: { ...SCHEMA.graph, nodes: [], edges: [] } };
	const [basics, graph] = starterTabs(empty, 1);
	assert.equal(readScript(basics.query).queries.length, 0);
	assert.equal(readScript(graph.query).queries.length, 0);
});

test("a program's MUTATE bindings come from Variables, by name with or without $", async () => {
	const { mutationNames, programBindings } = await import(
		"../src/features/query/editor/services/program.ts"
	);
	const program = "BEGIN; MUTATE $a; MUTATE $b; MUTATE $a; COMMIT;";
	assert.deepEqual(mutationNames(program), ["a", "b"]);
	const put = { mutation: "put_record", reference: { kind: "note", id: "n1" } };
	const ok = programBindings(program, JSON.stringify({ a: put, $b: put, other: 1 }));
	assert.equal(ok.ok, true);
	assert.deepEqual(Object.keys(ok.bindings), ["a", "b"]);
	const missing = programBindings(program, JSON.stringify({ a: put }));
	assert.equal(missing.ok, false);
	assert.match(missing.error, /MUTATE \$b has no mutation/);
	assert.equal(programBindings(program, JSON.stringify({ a: put, b: 3 })).ok, false);
	assert.deepEqual(programBindings("BEGIN; DROP TABLE note; COMMIT;", "not json"), {
		ok: true,
		bindings: {},
	});
	// A program of write statements names no binding, so Variables are not
	// read; MUTATE inside a string a statement writes is the string's.
	const written =
		'BEGIN; PUT record note:n1 AT VALID 1 (body "say \\"MUTATE $x\\" then MUTATE $y"); RETIRE record note:n0 AT VALID 1; COMMIT;';
	assert.deepEqual(mutationNames(written), []);
	assert.deepEqual(programBindings(written, "not json"), { ok: true, bindings: {} });
	assert.deepEqual(mutationNames(`${written.slice(0, -8)} mutate $z; COMMIT;`), ["z"]);
});
