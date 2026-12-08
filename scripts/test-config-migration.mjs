/**
 * The stored configuration's one conversion (src/shared/util/config/migrator.ts):
 * a version 1 or 2 profile's inherited `authentication` block becomes the
 * engine address `endpoint` and the control-plane bearer `controlToken`, for
 * profiles and templates, and a converted file is left as it is.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { applyMigrations } from "../src/shared/util/config/migrator.ts";

const settings = () => ({ behavior: {}, appearance: {}, templates: { list: [] } });

test("a version 2 profile keeps its engine address and its control-plane token", () => {
	const config = {
		configVersion: 2,
		settings: settings(),
		connections: [
			{
				id: "local",
				target: "runtime",
				queries: [],
				authentication: { protocol: "http", hostname: "localhost:9477", token: "" },
				lastNamespace: "ns",
			},
			{
				id: "control",
				target: "control-plane",
				queries: [],
				authentication: {
					protocol: "https",
					hostname: "control.example",
					token: "rrf_ent_x",
				},
			},
		],
	};
	const [local, control] = applyMigrations(config).connections;
	assert.deepEqual(local.endpoint, { protocol: "http", host: "localhost:9477" });
	assert.equal(local.controlToken, undefined, "an empty token is not kept");
	assert.equal("authentication" in local, false);
	assert.equal("lastNamespace" in local, false);
	assert.deepEqual(control.endpoint, { protocol: "https", host: "control.example" });
	assert.equal(control.controlToken, "rrf_ent_x");
});

test("an inherited WebSocket protocol becomes the HTTP one it pairs with", () => {
	const config = {
		settings: settings(),
		connections: [
			{ id: "a", queries: [], authentication: { protocol: "wss", hostname: "rrd.example" } },
		],
	};
	assert.deepEqual(applyMigrations(config).connections[0].endpoint, {
		protocol: "https",
		host: "rrd.example",
	});
});

test("a template's address moves from values to endpoint", () => {
	const config = { settings: settings(), connections: [] };
	config.settings.templates.list.push({
		id: "t",
		name: "Team",
		values: { protocol: "https", hostname: "engine.example:9477", token: "" },
	});
	const [template] = applyMigrations(config).settings.templates.list;
	assert.deepEqual(template.endpoint, { protocol: "https", host: "engine.example:9477" });
	assert.equal("values" in template, false);
});

test("a version 3 file is left as it is", () => {
	const connection = {
		id: "b",
		queries: [],
		endpoint: { protocol: "https", host: "rrd.example:9477" },
		controlToken: "t",
	};
	const config = {
		configVersion: 3,
		settings: settings(),
		connections: [structuredClone(connection)],
	};
	assert.deepEqual(applyMigrations(config).connections[0], connection);
});
