import assert from "node:assert/strict";
import { test } from "node:test";
import {
	chooseDiagram,
	hasOwnChoices,
	resolveDiagram,
} from "../src/features/knowledge/models/diagram-choices.ts";

const defaults = {
	layout: "right",
	nodeContent: "summary",
	lineStyle: "curved",
	linkMode: "all",
	hoverFocus: "neighbours",
};

test("a project draws with the app's defaults until it makes a choice", () => {
	assert.deepEqual(resolveDiagram(defaults), defaults);
	assert.deepEqual(resolveDiagram(defaults, {}), defaults);
	assert.deepEqual(resolveDiagram(defaults, { layout: "down", lineStyle: "straight" }), {
		...defaults,
		layout: "down",
		lineStyle: "straight",
	});
});

test("a project's choice holds when the default changes", () => {
	const project = { nodeContent: "fields" };
	assert.equal(
		resolveDiagram({ ...defaults, nodeContent: "name" }, project).nodeContent,
		"fields",
	);
});

test("choosing the default forgets the project's choice, so it follows the default again", () => {
	const made = chooseDiagram(defaults, undefined, "layout", "down");
	assert.deepEqual(made, { layout: "down" });
	assert.equal(hasOwnChoices(made), true);
	const back = chooseDiagram(defaults, made, "layout", "right");
	assert.deepEqual(back, {});
	assert.equal(hasOwnChoices(back), false);
	assert.equal(hasOwnChoices(undefined), false);
});
