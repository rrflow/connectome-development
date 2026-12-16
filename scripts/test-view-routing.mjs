import assert from "node:assert/strict";
import { test } from "node:test";
import { linkedView, viewAt, windowTitle } from "../src/app/router/project-menu.ts";

/** A small route tree in the shape projectAreas returns. */
const areas = [
	{
		id: "knowledge",
		label: "Knowledge",
		icon: "",
		hint: "",
		tabs: [
			{ label: "Tables", icon: "", hint: "", path: "knowledge/tables" },
			{ label: "Models", icon: "", hint: "", path: "knowledge/models" },
		],
	},
	{
		id: "query",
		label: "Query",
		icon: "",
		hint: "",
		tabs: [{ label: "Query", icon: "", hint: "", path: "query/editor" }],
	},
];

test("viewAt names the tab a project path shows, ignoring search and deeper segments", () => {
	assert.equal(viewAt(areas, "knowledge/models")?.tab.label, "Models");
	assert.equal(viewAt(areas, "/knowledge/models/?tab=diagram")?.tab.label, "Models");
	assert.equal(viewAt(areas, "knowledge/tables/person")?.tab.label, "Tables");
	assert.equal(viewAt(areas, "knowledge/tablesx"), undefined);
	assert.equal(viewAt(areas, ""), undefined);
});

test("windowTitle puts the view, then the project, then the app", () => {
	assert.equal(
		windowTitle({ app: "Connectome", pinned: false, project: "shop", view: "Models" }),
		"Models - shop - Connectome",
	);
	assert.equal(windowTitle({ app: "Connectome", pinned: true }), "Connectome (Pinned)");
	assert.equal(
		windowTitle({ app: "Connectome", pinned: false, project: "shop" }),
		"shop - Connectome",
	);
});

test("linkedView keeps the two old hosts and reads any view path", () => {
	assert.equal(linkedView(areas, "query"), "query/editor");
	assert.equal(linkedView(areas, "tables"), "knowledge/tables");
	assert.equal(linkedView(areas, "knowledge", "models"), "knowledge/models");
	assert.equal(linkedView(areas, "knowledge", "/models/"), "knowledge/models");
	assert.equal(linkedView(areas, "query", "editor"), "query/editor");
	// A link made before a view moved still opens it.
	assert.equal(linkedView(areas, "workbench", "query"), "query/editor");
});

test("linkedView opens an area's first tab and refuses unknown views", () => {
	assert.equal(linkedView(areas, "knowledge"), "knowledge/tables");
	assert.equal(linkedView(areas, "nowhere"), undefined);
	assert.equal(linkedView(areas, "knowledge", "missing"), undefined);
});
