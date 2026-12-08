/**
 * The wait between tries at an engine that stopped answering
 * (src/rrflow/connection/reconnect.ts): it doubles from one second, stops growing
 * at thirty, never runs out, and is spread so windows do not ask at once.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
	RECONNECT_FIRST_MS,
	RECONNECT_MOST_MS,
	reconnectDelay,
} from "../src/rrflow/connection/reconnect.ts";

test("the wait doubles from one second", () => {
	assert.equal(reconnectDelay(1, 0), RECONNECT_FIRST_MS);
	assert.equal(reconnectDelay(2, 0), 2_000);
	assert.equal(reconnectDelay(3, 0), 4_000);
	assert.equal(reconnectDelay(5, 0), 16_000);
});

test("the wait stops growing at thirty seconds, however many tries", () => {
	assert.equal(reconnectDelay(6, 0), RECONNECT_MOST_MS);
	assert.equal(reconnectDelay(1_000, 0), RECONNECT_MOST_MS);
	assert.equal(reconnectDelay(Number.MAX_SAFE_INTEGER, 0), RECONNECT_MOST_MS);
});

test("the spread shortens a wait by at most a fifth", () => {
	assert.equal(reconnectDelay(1, 0.999_999), 800);
	assert.equal(reconnectDelay(6, 0.5), 27_000);
	for (let attempt = 1; attempt < 12; attempt += 1) {
		const wait = reconnectDelay(attempt);
		const base = reconnectDelay(attempt, 0);
		assert.ok(wait <= base && wait >= base * 0.8, `${attempt}: ${wait}`);
	}
});

test("a try counted below one waits as the first", () => {
	assert.equal(reconnectDelay(0, 0), RECONNECT_FIRST_MS);
	assert.equal(reconnectDelay(-3, 0), RECONNECT_FIRST_MS);
});
