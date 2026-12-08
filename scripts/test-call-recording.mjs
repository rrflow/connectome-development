/**
 * Every native command the window sends goes through one path in
 * src/rrflow/session.ts, and that path records it in the call log: the
 * command, its outcome and its failure, never its arguments. The Tauri bridge
 * is replaced by a stand-in that answers one command and refuses another.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

globalThis.window = globalThis;
globalThis.isTauri = true;
globalThis.__TAURI_INTERNALS__ = {
	transformCallback: () => 1,
	invoke: async (command, args) => {
		if (command === "rrd_schema") throw { message: "engine is starting", retryable: true };
		return { command, profile: args.profile };
	},
};

const { callLog } = await import("../src/rrflow/connection/call-log.ts");
const { RrdCommandError, RrdSessionClient } = await import("../src/rrflow/session.ts");

test("an answered and a refused command are both recorded, without arguments", async () => {
	callLog.configure(true, 20);
	callLog.clear();
	const client = new RrdSessionClient("profile-1");
	await client.disconnect();
	await assert.rejects(client.schema(), (error) => {
		assert.ok(error instanceof RrdCommandError);
		assert.equal(error.retryable, true);
		return true;
	});
	const [schema, disconnect] = callLog.entries();
	assert.equal(disconnect.command, "rrd_disconnect");
	assert.equal(disconnect.outcome, "answered");
	assert.equal(schema.command, "rrd_schema");
	assert.equal(schema.outcome, "failed");
	assert.equal(schema.message, "engine is starting");
	assert.equal(schema.retryable, true);
	assert.ok(schema.durationMs >= 0);
	assert.equal(JSON.stringify(callLog.entries()).includes("profile-1"), false);
});

test("nothing is recorded while recording is off", async () => {
	callLog.configure(false, 20);
	callLog.clear();
	await new RrdSessionClient("profile-2").disconnect();
	assert.equal(callLog.entries().length, 0);
});
