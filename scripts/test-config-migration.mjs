/**
 * The stored configuration without compatibility (src/shared/util/config/migrator.ts):
 * pre-release converts nothing. A profile or template saved before version 3
 * keeps its name and tabs, gets an empty address to be entered again, and
 * loses the inherited `authentication` block unread; a version 3 file is left
 * as it is.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { applyMigrations } from "../src/shared/util/config/migrator.ts";

const settings = () => ({ behavior: {}, appearance: {}, templates: { list: [] } });

test("a version 2 profile is not converted: its address starts empty", () => {
	const config = {
		configVersion: 2,
		settings: settings(),
		connections: [
			{
				id: "control",
				name: "Enterprise",
				target: "control-plane",
				queries: [{ id: "q", query: "SELECT" }],
				authentication: {
					protocol: "https",
					hostname: "control.example",
					token: "rrf_ent_x",
				},
				lastNamespace: "ns",
			},
		],
	};
	const [control] = applyMigrations(config).connections;
	assert.deepEqual(control.endpoint, { protocol: "http", host: "" });
	assert.equal(control.controlToken, undefined, "the inherited token is not carried over");
	assert.equal("authentication" in control, false);
	assert.equal("lastNamespace" in control, false);
	assert.equal(control.name, "Enterprise");
	assert.equal(control.queries.length, 1);
});

test("a version 2 template is not converted: its address starts empty", () => {
	const config = { settings: settings(), connections: [] };
	config.settings.templates.list.push({
		id: "t",
		name: "Team",
		values: { protocol: "https", hostname: "engine.example:9477", token: "" },
	});
	const [template] = applyMigrations(config).settings.templates.list;
	assert.deepEqual(template.endpoint, { protocol: "http", host: "" });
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

test("the designer keeps its own open sections and drops the inherited drawer's", () => {
	const config = {
		configVersion: 3,
		settings: settings(),
		connections: [],
		openDesignerPanels: ["general", "permissions", "fields", "events"],
	};
	assert.deepEqual(applyMigrations(config).openDesignerPanels, ["general", "fields"]);
});

test("the schema diagram layout loads as a known layout", () => {
	const config = {
		configVersion: 3,
		settings: { ...settings(), appearance: { defaultDiagramLayout: "elk" } },
		connections: [],
	};
	assert.equal(applyMigrations(config).settings.appearance.defaultDiagramLayout, "right");
	config.settings.appearance.defaultDiagramLayout = "down";
	assert.equal(applyMigrations(config).settings.appearance.defaultDiagramLayout, "down");
});

test("hidden sidebar areas load as a list of names and the inherited view list is dropped", () => {
	const config = {
		configVersion: 3,
		settings: {
			...settings(),
			appearance: { hiddenSidebarAreas: ["knowledge", 3], sidebarViews: { query: false } },
		},
		connections: [],
	};
	const appearance = applyMigrations(config).settings.appearance;
	assert.deepEqual(appearance.hiddenSidebarAreas, ["knowledge"]);
	assert.equal(appearance.sidebarViews, undefined);
});

test("the schema diagram's node content loads as names, counts or fields", () => {
	const config = {
		configVersion: 3,
		settings: { ...settings(), appearance: { defaultDiagramNodeContent: "simple" } },
		connections: [],
	};
	assert.equal(applyMigrations(config).settings.appearance.defaultDiagramNodeContent, "summary");
	config.settings.appearance.defaultDiagramNodeContent = "fields";
	assert.equal(applyMigrations(config).settings.appearance.defaultDiagramNodeContent, "fields");
});

test("a project's own diagram choices keep only known options with known values", () => {
	const config = {
		configVersion: 3,
		settings: settings(),
		connections: [
			{ id: "a", diagram: { layout: "down", nodeContent: "simple", strategy: "x" } },
			{ id: "b", diagram: "aligned" },
		],
	};
	const [a, b] = applyMigrations(config).connections;
	assert.deepEqual(a.diagram, { layout: "down" });
	assert.equal(b.diagram, undefined);
});
