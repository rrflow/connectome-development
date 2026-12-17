/**
 * The windows of one Connectome stay on the same configuration
 * (src/shell/config/window-sync.ts).
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { createWindowSync } from "../src/shell/config/window-sync.ts";

const settled = () => new Promise((resolve) => setTimeout(resolve));

/** A window whose messages wait until the test lets them through. */
function windowOf(name) {
	const state = { config: 0, sent: [], errors: [], waiting: [] };
	const sync = createWindowSync({
		window: name,
		read: () => state.config,
		apply: (config) => {
			state.config = config;
			state.receivingWhileApplied = sync.receiving;
		},
		send: (message) => {
			state.sent.push(message);
			return new Promise((resolve, reject) => state.waiting.push({ resolve, reject }));
		},
		onError: (error) => state.errors.push(error.message),
	});
	const change = (config) => {
		state.config = config;
		sync.announce();
	};
	return { state, sync, change };
}

test("a window does not go back to its own earlier change", () => {
	const { state, sync, change } = windowOf("a");
	change(1);
	change(2);
	sync.receive(state.sent[0]);
	assert.equal(state.config, 2);
});

test("changes made while a message is on its way are sent after it, as they ended", async () => {
	const { state, change } = windowOf("a");
	change(1);
	change(2);
	change(3);
	assert.deepEqual(state.sent, [{ from: "a", config: 1 }]);
	state.waiting[0].resolve();
	await settled();
	assert.deepEqual(state.sent.slice(1), [{ from: "a", config: 3 }]);
	state.waiting[1].resolve();
	await settled();
	assert.equal(state.sent.length, 2);
});

test("a message that cannot be sent is reported, and the next change is sent", async () => {
	const { state, change } = windowOf("a");
	change(1);
	state.waiting[0].reject(new Error("no window"));
	await settled();
	assert.deepEqual(state.errors, ["no window"]);
	change(2);
	assert.deepEqual(state.sent.at(-1), { from: "a", config: 2 });
});

test("another window's change is taken, and known as another's while it is", () => {
	const { state, sync } = windowOf("a");
	sync.receive({ from: "b", config: 7 });
	assert.equal(state.config, 7);
	assert.equal(state.receivingWhileApplied, true);
	assert.equal(sync.receiving, false);
});
