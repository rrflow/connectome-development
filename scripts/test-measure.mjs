/**
 * The Measurements view's words (src/features/engine/measurements/measure.ts): how a length of time
 * reads, what "usually up to" is, the order of the rows, what stands out, and
 * what is copied and saved.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
	holderRows,
	measurementFile,
	measurementFileName,
	measurementText,
	operationName,
	operationRows,
	spanText,
	standsOut,
	totals,
	typical,
	workName,
} from "../src/features/engine/measurements/measure.ts";

const BOUNDS = [
	100, 250, 500, 1_000, 2_500, 5_000, 10_000, 25_000, 50_000, 100_000, 250_000, 500_000,
	1_000_000, 5_000_000, 30_000_000, 120_000_000,
];

/** A histogram with the given durations, in microseconds, as the engine would count them. */
function histogram(...micros) {
	const counts = new Array(BOUNDS.length + 1).fill(0);
	for (const value of micros) {
		const bucket = BOUNDS.findIndex((bound) => value <= bound);
		counts[bucket === -1 ? BOUNDS.length : bucket] += 1;
	}
	return {
		bounds_micros: BOUNDS,
		counts,
		sum_micros: micros.reduce((sum, value) => sum + value, 0),
		max_micros: Math.max(0, ...micros),
	};
}

const operation = (name, durations, refused = 0, inFlight = 0) => ({
	operation: name,
	succeeded: durations.length - refused,
	refused,
	in_flight: inFlight,
	duration: histogram(...durations),
});

const quiet = {
	format_version: 1,
	instance_id: "instance-a",
	observed_at_unix_ms: 1_800_000_060_000,
	measured_since_unix_ms: 1_800_000_000_000,
	operations: [operation("memory-read", [9_000, 12_000]), operation("memory-save", [18_000])],
	writer_slot: {
		waiting: 0,
		held: false,
		admitted: 1,
		refused: 0,
		wait: histogram(200),
		refused_wait: histogram(),
		holders: [{ work: "SaveMemory", held: histogram(5_000) }],
	},
	process: { resident_bytes: 275_410_944, cpu_time_ms: 109_656 },
};

const busy = {
	...quiet,
	operations: [
		operation("context-assemble", [6_301_500]),
		operation("memory-save", [18_000, 5_059_000]),
		operation("query-execute", [1_300_000, 51_369_400, 9_700_000, 20_000], 2, 1),
		operation("memory-read", [10_000]),
	],
	writer_slot: {
		waiting: 2,
		held: true,
		admitted: 8,
		refused: 1,
		wait: histogram(200, 4_900_000),
		refused_wait: histogram(33_000_000),
		holders: [
			{ work: "InventoryPublish", held: histogram(19_900_000, 7_600_000) },
			{ work: "ParseCommit", held: histogram(400_000, 8_100_000, 900_000) },
			{ work: "SaveMemory", held: histogram(5_000, 8_000) },
			{ work: "[ControlTransition]", held: histogram(2_000) },
		],
	},
};

test("a length of time reads in the unit a person would say", () => {
	assert.equal(spanText(180), "180 µs");
	assert.equal(spanText(1_500), "1.5 ms");
	assert.equal(spanText(12_400), "12 ms");
	assert.equal(spanText(1_400_000), "1.4 s");
	assert.equal(spanText(51_369_400), "51 s");
	assert.equal(spanText(125_000_000), "2 min 5 s");
});

test("usually up to is the bound half of the requests finished within, never above the slowest", () => {
	assert.equal(typical(histogram()), null);
	assert.equal(typical(histogram(9_000, 12_000, 40_000)), 25_000);
	// One request: its bucket's bound is 25 ms, but it took 18 ms.
	assert.equal(typical(histogram(18_000)), 18_000);
	// Above the last bound there is no bound: the slowest stands in.
	assert.equal(typical(histogram(200_000_000)), 200_000_000);
});

test("an operation is named in words and the rows lead with the one that took the most time", () => {
	assert.equal(operationName("query-transaction-execute"), "Query transaction execute");
	const rows = operationRows(busy);
	assert.deepEqual(
		rows.map((row) => row.operation),
		["query-execute", "context-assemble", "memory-save", "memory-read"],
	);
	assert.deepEqual(
		[rows[0].answered, rows[0].refused, rows[0].inFlight, rows[0].longestMicros],
		[4, 2, 1, 51_369_400],
	);
	assert.equal(Math.round(rows.reduce((sum, row) => sum + row.share, 0) * 1000), 1000);
	assert.deepEqual(totals(rows), { answered: 8, refused: 2, inFlight: 1 });
	assert.equal(operationRows({ operations: [operation("memory-read", [])] })[0].share, 0);
});

test("nothing stands out on a quiet engine", () => {
	assert.deepEqual(standsOut(quiet), []);
});

test("waiting writes, refused writes, slow requests and refusals are each said in a sentence", () => {
	assert.deepEqual(standsOut(busy), [
		"2 writes are waiting right now for the engine's one writer.",
		"1 write was turned away before getting the writer; the longest had waited 33 s.",
		"A write waited 4.9 s for the writer before it could start.",
		"Storing the list of the project's files kept the writer for 20 s at the longest; nothing else could be written meanwhile.",
		"Storing a batch of parsed files kept the writer for 8.1 s at the longest; nothing else could be written meanwhile.",
		"Query execute took 85% of all the time the engine spent answering.",
		"The slowest Query execute took 51 s.",
		"The slowest Context assemble took 6.3 s.",
		"The slowest Memory save took 5.1 s.",
		"2 of 4 Query execute requests were refused.",
	]);
});

test("a kind of work is said in words, and the rows lead with what kept the writer longest in all", () => {
	assert.equal(workName("ParseCommit"), "Storing a batch of parsed files");
	assert.equal(workName("CommitTransaction"), "Commit transaction");
	assert.equal(workName("[ControlTransition]"), "Control transition (several at once)");
	const rows = holderRows(busy);
	assert.deepEqual(
		rows.map((row) => row.work),
		["InventoryPublish", "ParseCommit", "SaveMemory", "[ControlTransition]"],
	);
	assert.deepEqual(
		[rows[0].times, rows[0].longestMicros, rows[0].totalMicros],
		[2, 19_900_000, 27_500_000],
	);
	assert.equal(Math.round(rows[0].share * 100), 74);
	assert.deepEqual(holderRows({ writer_slot: { holders: [] } }), []);
});

test("what is copied is plain text with the totals, what stands out and every row", () => {
	const text = measurementText(busy);
	assert.match(text, /^RRFlow engine measurements, 2027-01-15T08:01:00\.000Z\n/);
	assert.match(text, /Requests answered: 8 \(2 refused\), 1 in flight\n/);
	assert.match(
		text,
		/Writes: 8 given the writer, 1 turned away, 2 waiting now; longest wait 4\.9 s\n/,
	);
	assert.match(text, /Memory: 263 MiB\nProcessor time used: 1 min 50 s\n/);
	assert.match(text, /- The slowest Query execute took 51 s\.\n/);
	assert.match(text, /\nQuery execute \| 4 \| 2 \| 5\.0 s \| 51 s \| 1 min 2 s\n/);
	assert.match(
		text,
		/\nWhat kept the writer \| Times \| Usually up to \| Longest \| Time in all\n/,
	);
	assert.match(text, /\nStoring the list of the project's files \| 2 \| 20 s \| 20 s \| 28 s\n/);
	assert.doesNotMatch(measurementText(quiet), /What stands out/);
	const bare = measurementText({ ...quiet, process: {} });
	assert.doesNotMatch(bare, /Memory:|Processor time/);
});

test("the saved file holds the engine's answer whole, with when it was saved", () => {
	const saved = JSON.parse(measurementFile(busy, 1_800_000_061_000));
	assert.equal(saved.format, "connectome-engine-measurements-v1");
	assert.equal(saved.saved_at_unix_ms, 1_800_000_061_000);
	assert.deepEqual(saved.measurements, busy);
	assert.equal(saved.stands_out.length, 10);
	assert.equal(
		measurementFileName(1_800_000_061_000),
		"engine-measurements-2027-01-15T080101.json",
	);
});
