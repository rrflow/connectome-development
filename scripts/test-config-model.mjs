/**
 * Everything the window saves, held to one description
 * (src/shell/config/model/config.ts): what is missing has its default, what
 * cannot be read costs only itself and is named, and what a person added to
 * their own workbench templates is theirs.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { createBaseConfig, readConfig } from "../src/shell/config/model/config.ts";

const connection = (more = {}) => ({ id: "a", name: "Atlas", ...more });

test("nothing saved is the configuration before anything was chosen", () => {
	assert.deepEqual(readConfig({}), { config: createBaseConfig(), unread: [] });
	const { settings } = createBaseConfig();
	assert.equal(settings.appearance.colorScheme, "dark");
	assert.equal(settings.appearance.defaultDiagramLayout, "right");
	assert.equal(settings.serving.outputRefillMs, 500);
});

test("what was saved is read back as it was", () => {
	const saved = createBaseConfig();
	saved.connections = readConfig({
		connections: [
			connection({
				target: "control-plane",
				endpoint: { protocol: "https", host: "control.example" },
				controlToken: "t",
				queries: [{ id: "q", query: "FROM record:document", name: "One" }],
				activeQuery: "q",
				diagram: { layout: "down" },
			}),
		],
	}).config.connections;
	saved.settings.appearance.accent = "violet";
	saved.keybindings = { "run-query": ["mod", "enter"] };
	assert.deepEqual(readConfig(JSON.parse(JSON.stringify(saved))), { config: saved, unread: [] });
});

test("a setting that cannot be read has its default, and the others stay", () => {
	const { config, unread } = readConfig({
		settings: { appearance: { windowScale: "big", accent: "violet" } },
		connections: [connection()],
	});
	assert.equal(config.settings.appearance.windowScale, 100);
	assert.equal(config.settings.appearance.accent, "violet");
	assert.equal(config.connections.length, 1);
	assert.equal(unread.length, 1);
	assert.match(unread[0], /windowScale/);
});

test("a part that cannot be read costs only itself", () => {
	const { config, unread } = readConfig({
		connections: [
			connection({
				queries: [{ id: "q", query: "one" }, { query: "no id" }, { id: "r" }],
				diagram: { layout: "elk", lineStyle: "straight" },
			}),
			{ name: "no id" },
			7,
			connection({ id: "b" }),
		],
	});
	assert.deepEqual(
		config.connections.map(({ id }) => id),
		["a", "b"],
	);
	assert.deepEqual(
		config.connections[0].queries.map(({ id }) => id),
		["q", "r"],
	);
	assert.deepEqual(config.connections[0].diagram, { lineStyle: "straight" });
	assert.equal(unread.length, 4);
});

test("a file that is no configuration is read as none, and says so", () => {
	for (const saved of [null, 7, "x", []]) {
		const { config, unread } = readConfig(saved);
		assert.deepEqual(config, createBaseConfig());
		assert.equal(unread.length, 1);
	}
	const { config, unread } = readConfig({ settings: 1, connections: "x", keybindings: null });
	assert.deepEqual(config, createBaseConfig());
	assert.equal(unread.length, 3);
});

test("a password block an earlier client saved is not kept", () => {
	const { config } = readConfig({
		connections: [connection({ authentication: { token: "secret" } })],
	});
	assert.equal(JSON.stringify(config).includes("secret"), false);
});

test("what a person added to a workbench template is kept", () => {
	const template = { id: "t", name: "Mine", extra: { nested: true }, steps: [] };
	const { config, unread } = readConfig({
		connections: [connection({ workbench: { templates: [template] } })],
	});
	const [kept] = config.connections[0].workbench.templates;
	assert.deepEqual(kept.extra, { nested: true });
	assert.deepEqual(kept.learningEvents, []);
	assert.deepEqual(unread, []);
});

test("reading does not change what it was given", () => {
	const saved = { settings: { appearance: { windowScale: "big" } }, connections: [7] };
	const before = structuredClone(saved);
	readConfig(saved);
	assert.deepEqual(saved, before);
});
