/**
 * How Home words the engine's reading of a project
 * (src/features/overview/home/reading.ts): the newest pass, what it is doing,
 * and the totals of the engine's per-file records.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
	describeJob,
	newestJob,
	readTotals,
	totalsQuery,
} from "../src/features/overview/home/reading.ts";

const job = (fields) => ({
	job_id: "job",
	generation: "1",
	created_at_unix_ms: "1000",
	updated_at_unix_ms: "2000",
	state: "running",
	next_phase: "parse",
	...fields,
});
const row = (status, files, symbols, chunks) => ({
	identity: `aggregate:group:${status}`,
	values: {},
	typed: {
		status: { type: "string", value: status },
		files: { type: "unsigned", value: String(files) },
		symbols: { type: "unsigned", value: String(symbols) },
		chunks: { type: "unsigned", value: String(chunks) },
	},
});

test("the totals query groups the per-file records by status", () => {
	assert.equal(
		totalsQuery(42),
		"FROM record:source-parse AT VALID 42 KNOWN HEAD PROJECT status, COUNT(*) AS files, SUM(symbols) AS symbols, SUM(chunks) AS chunks GROUP BY status",
	);
});

test("parsed files carry the symbols and chunks; refused and lost files are counted apart", () => {
	assert.deepEqual(
		readTotals([
			row("parsed", 553, 23714, 5097),
			row("rejected", 2, 0, 0),
			row("lost", 1, 0, 0),
		]),
		{ parsed: 553, refused: 2, retry: 1, symbols: 23714, chunks: 5097 },
	);
	assert.deepEqual(readTotals([]), { parsed: 0, refused: 0, retry: 0, symbols: 0, chunks: 0 });
});

test("an answer this build cannot read is refused, not shown as zero", () => {
	assert.throws(() => readTotals([row("mystery", 1, 0, 0)]), /unknown file status mystery/);
	const text = row("parsed", 1, 0, 0);
	text.typed.files = { type: "string", value: "1" };
	assert.throws(() => readTotals([text]), /no whole number for files/);
});

test("the newest pass has the highest generation, then the latest start", () => {
	const jobs = [
		job({ job_id: "a", generation: "2", created_at_unix_ms: "5" }),
		job({ job_id: "b", generation: "10", created_at_unix_ms: "1" }),
		job({ job_id: "c", generation: "10", created_at_unix_ms: "3" }),
	];
	assert.equal(newestJob(jobs)?.job_id, "c");
	assert.equal(newestJob([]), null);
});

test("each state of a pass is said in plain words", () => {
	assert.equal(describeJob(null).label, "Not started");
	assert.deepEqual(describeJob(job({ next_phase: "inventory" })), {
		color: "blue",
		label: "Working",
		headline: "Listing the project's files.",
		working: true,
	});
	assert.equal(describeJob(job({})).headline, "Reading the files.");
	assert.equal(describeJob(job({ next_phase: "entity_link" })).headline, "Step: entity link.");
	assert.equal(describeJob(job({ state: "succeeded", next_phase: null })).working, false);
	assert.equal(
		describeJob(job({ state: "failed" })).headline,
		"Stopped with a failure at: Reading the files.",
	);
	assert.equal(describeJob(job({ state: "paused" })).label, "Paused");
	assert.equal(describeJob(job({ state: "cancelled", next_phase: null })).label, "Cancelled");
});
