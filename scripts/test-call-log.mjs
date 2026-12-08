/**
 * The record of this window's calls to the engine
 * (src/rrflow/connection/call-log.ts): kept only while recording is on,
 * newest first, bounded, summed per command and saved as JSON.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
	CALL_LOG_LARGEST,
	CALL_LOG_SMALLEST,
	CallLog,
	callLogFile,
	summarizeCalls,
} from "../src/rrflow/connection/call-log.ts";

test("nothing is kept until recording is on", () => {
	const log = new CallLog();
	log.record("rrd_query", 1, 5, null);
	assert.equal(log.entries().length, 0);
	log.configure(true, 50);
	log.record("rrd_query", 2, 5, null);
	assert.equal(log.entries().length, 1);
	log.configure(false, 50);
	log.record("rrd_query", 3, 5, null);
	assert.equal(log.entries().length, 1, "stopping keeps what was recorded");
});

test("calls are newest first and the oldest leave when the log is full", () => {
	const log = new CallLog();
	log.configure(true, CALL_LOG_SMALLEST);
	for (let at = 1; at <= 15; at++) log.record(`c${at}`, at, at, null);
	const kept = log.entries();
	assert.equal(kept.length, CALL_LOG_SMALLEST);
	assert.equal(kept[0].command, "c15");
	assert.equal(kept.at(-1)?.command, "c6");
	log.configure(true, 1);
	assert.equal(log.capacity, CALL_LOG_SMALLEST, "the size has a floor");
	log.configure(true, 1e9);
	assert.equal(log.capacity, CALL_LOG_LARGEST, "and a ceiling");
});

test("a failure keeps its message and whether it may be retried", () => {
	const log = new CallLog();
	log.configure(true, 20);
	log.record("rrd_connect", 10, 3.149, { message: "engine is starting", retryable: true });
	const [call] = log.entries();
	assert.equal(call.outcome, "failed");
	assert.equal(call.message, "engine is starting");
	assert.equal(call.retryable, true);
	assert.equal(call.durationMs, 3.1);
});

test("readers hear each change and the list is replaced, not edited", () => {
	const log = new CallLog();
	log.configure(true, 20);
	let heard = 0;
	const stop = log.subscribe(() => heard++);
	const before = log.entries();
	log.record("rrd_schema", 1, 1, null);
	assert.notEqual(log.entries(), before);
	log.clear();
	assert.equal(heard, 2);
	stop();
	log.record("rrd_schema", 2, 1, null);
	assert.equal(heard, 2);
});

test("calls are summed per command, busiest first, with median and slowest", () => {
	const log = new CallLog();
	log.configure(true, 20);
	for (const ms of [4, 1, 9]) log.record("rrd_query", 1, ms, null);
	log.record("rrd_schema", 1, 2, { message: "no", retryable: false });
	const [query, schema] = summarizeCalls(log.entries());
	assert.deepEqual(query, {
		command: "rrd_query",
		calls: 3,
		failed: 0,
		slowestMs: 9,
		medianMs: 4,
	});
	assert.deepEqual(schema, {
		command: "rrd_schema",
		calls: 1,
		failed: 1,
		slowestMs: 2,
		medianMs: 2,
	});
	const file = JSON.parse(callLogFile(log.entries(), 0));
	assert.equal(file.saved_at, "1970-01-01T00:00:00.000Z");
	assert.equal(file.calls[0].id, 1, "the file reads oldest first");
	assert.equal(file.calls.length, 4);
	assert.equal("args" in file.calls[0], false, "arguments are never kept");
});
