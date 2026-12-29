/**
 * The Engine board's words (src/features/engine/components/board.ts): each
 * part of the engine said from the numbers it reported, and never more.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { boardParts, boardSummary, STATE_LABEL } from "../src/features/engine/components/board.ts";

const BOUNDS = [
	100, 250, 500, 1_000, 2_500, 5_000, 10_000, 25_000, 50_000, 100_000, 250_000, 500_000,
	1_000_000, 5_000_000, 30_000_000, 120_000_000,
];
const histogram = (max = 0, n = max ? 1 : 0) => ({
	bounds_micros: BOUNDS,
	counts: [n, ...new Array(BOUNDS.length).fill(0)],
	sum_micros: max,
	max_micros: max,
});
const metrics = (slot = {}) => ({
	operations: [],
	writer_slot: {
		waiting: 0,
		held: false,
		admitted: 40,
		refused: 0,
		wait: histogram(4_900_000),
		refused_wait: histogram(),
		holders: [],
		...slot,
	},
	process: {},
});
const reading = {
	observedAtMs: 2_000,
	head: 5_300,
	oldestRetained: 1,
	kv: {
		physicalSequence: 83_822,
		durableSequence: 83_649,
		walBytes: 6_402_011,
		memtableKeys: 113,
		memtableBytes: 6_400_000,
		segments: 4,
		segmentBytes: 52_428_800,
		flushes: 3,
		compactions: 1,
	},
	cld: { enabled: false, pending: false, through_cursor: 0, files: 0, stopped: null },
	queryIndexes: 3,
};
const quiet = {
	reading,
	activity: null,
	indexes: [
		{ kind: "scalar", state: "ready", artifact_rows: 10 },
		{ kind: "bm25", state: "ready", artifact_rows: 21_000 },
		{ kind: "bm25", state: "ready", artifact_rows: 4_000 },
	],
	collections: [],
	artifacts: [],
	metrics: metrics(),
	records: 26_000,
	relations: 1,
	queryMs: 12.4,
};
const part = (input, id) => boardParts(input).find((entry) => entry.id === id);

test("every part is on the board, in the order a write and then a read pass through", () => {
	assert.deepEqual(
		boardParts(quiet).map((entry) => entry.part),
		[
			"rrflowTX",
			"WAL",
			"rrflowLSM",
			"rrflowCLD",
			"rrflowDB",
			"rrflowQL",
			"BM25",
			"HNSW",
			"TurboQuant",
			"M-tree",
		],
	);
	for (const entry of boardParts(quiet)) {
		assert.ok(entry.what.endsWith("."), entry.id);
		assert.ok(STATE_LABEL[entry.state], entry.id);
	}
});

test("a quiet engine is ready, and says what it holds", () => {
	assert.equal(part(quiet, "transactions").state, "ready");
	assert.equal(
		part(quiet, "transactions").now,
		"40 writes since the engine started; the longest wait for a turn was 4.9 s.",
	);
	assert.equal(part(quiet, "log").now, "83,822 entries written so far; 6.1 MiB kept.");
	assert.equal(part(quiet, "hot").now, "113 keys in memory, 4 files on disk (50.0 MiB).");
	assert.equal(part(quiet, "records").now, "26,000 records and 1 relation.");
	assert.equal(part(quiet, "queries").now, "A test query came back in 12 ms. 1 index set up.");
	assert.deepEqual(
		[part(quiet, "text").state, part(quiet, "text").now],
		["ready", "2 text indexes over 25,000 entries."],
	);
});

test("work since the last look is said as work", () => {
	const busy = {
		...quiet,
		activity: {
			seconds: 5.2,
			changes: 7,
			physicalMutations: 310,
			walRetainedBytesChange: 9_000,
			flushes: 1,
			compactions: 1,
			cldCursorAdvance: null,
		},
		metrics: metrics({ waiting: 2, held: true }),
	};
	assert.deepEqual(
		["transactions", "log", "hot", "records"].map((id) => part(busy, id).state),
		["working", "working", "working", "working"],
	);
	assert.equal(
		part(busy, "transactions").now,
		"A write is in progress; 2 writes waiting for a turn.",
	);
	assert.equal(part(busy, "log").now, "310 entries written in the last 5 seconds; 6.1 MiB kept.");
	assert.match(
		part(busy, "hot").now,
		/^Moved memory to disk or merged files 2 times in the last 5 seconds\./,
	);
	assert.match(part(busy, "records").now, /^7 changes committed in the last 5 seconds\./);
});

test("a part with nothing to work on says why, and is never called working", () => {
	for (const id of ["vectors", "compact"]) {
		assert.equal(part(quiet, id).state, "idle");
		assert.match(part(quiet, id).why, /it does not make them/);
	}
	assert.equal(part({ ...quiet, indexes: [] }, "text").state, "idle");
	const cold = part(quiet, "cold");
	assert.deepEqual([cold.state, cold.now], ["off", "Off for this installation."]);
	assert.equal(part(quiet, "metric-tree").state, "missing");
	assert.equal(part(quiet, "metric-tree").link, undefined);
});

test("vectors that were given are searched exactly until a graph and compact copies exist", () => {
	const collections = [
		{
			collection_id: "chunks",
			generation: 1,
			updated_at_unix_ms: 1,
			configuration_sha256: "",
			payload_indexes: 0,
			vectors: [{ name: "text" }],
		},
	];
	const given = { ...quiet, collections };
	assert.deepEqual(
		[part(given, "vectors").state, part(given, "vectors").now],
		["idle", "1 collection, 1 kind of vector, searched by comparing every vector."],
	);
	assert.equal(part(given, "compact").state, "idle");
	const built = {
		...given,
		artifacts: [
			{ kind: "hnsw", object_length: 2_097_152 },
			{ kind: "turbo_quant", object_length: 1_048_576 },
			{ kind: "exact_segment", object_length: 9 },
		],
	};
	assert.equal(
		part(built, "vectors").now,
		"1 collection, 1 kind of vector. 1 search graph built (2.0 MiB).",
	);
	assert.deepEqual(
		[part(built, "compact").state, part(built, "compact").now],
		["ready", "1 compact copy published (1.0 MiB)."],
	);
});

test("what was not reported is no reading, never a zero", () => {
	const blind = {
		...quiet,
		metrics: null,
		collections: null,
		queryMs: null,
		reading: {
			...reading,
			cld: null,
			kv: {
				...reading.kv,
				walBytes: null,
				physicalSequence: null,
				segments: null,
				memtableKeys: null,
			},
		},
	};
	assert.deepEqual(
		["transactions", "log", "hot", "cold", "queries", "vectors", "compact"].map(
			(id) => part(blind, id).state,
		),
		new Array(7).fill("unknown"),
	);
});

test("the board is summed in one sentence", () => {
	assert.equal(
		boardSummary(boardParts(quiet)),
		"10 parts: 6 ready, 2 with nothing to work on yet, 1 switched off, 1 not built yet.",
	);
});
