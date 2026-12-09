/**
 * The layered layout (src/shared/ui/graph/layered.ts layerGraph).
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import Graph from "graphology";
import { layerGraph } from "../src/shared/ui/graph/layered.ts";

function graph(edges, extra = [], type = "directed") {
	const model = new Graph({ type, multi: true, allowSelfLoops: true });
	const add = (node) => {
		if (!model.hasNode(node))
			model.addNode(node, { label: node, x: 0, y: 0, size: 3, color: "" });
	};
	for (const [from, to] of edges) {
		add(from);
		add(to);
		model.addEdge(from, to, { weight: 1, size: 1 });
	}
	for (const node of extra) add(node);
	return model;
}
const x = (model, node) => model.getNodeAttribute(node, "x");
const y = (model, node) => model.getNodeAttribute(node, "y");

test("each link steps one layer to the right", () => {
	const model = graph([
		["a", "b"],
		["b", "c"],
		["a", "c"],
	]);
	layerGraph(model);
	assert.ok(x(model, "a") < x(model, "b"));
	assert.ok(x(model, "b") < x(model, "c"));
});

test("a cycle is still drawn in layers, every node placed once", () => {
	const model = graph([
		["a", "b"],
		["b", "c"],
		["c", "a"],
		["c", "c"],
	]);
	layerGraph(model);
	const columns = new Set(["a", "b", "c"].map((node) => x(model, node)));
	assert.equal(columns.size, 3);
});

test("left mirrors right, and down turns the layers into rows", () => {
	const right = graph([["a", "b"]]);
	const left = graph([["a", "b"]]);
	const down = graph([["a", "b"]]);
	layerGraph(right, "right");
	layerGraph(left, "left");
	layerGraph(down, "down");
	assert.equal(x(left, "b"), -x(right, "b"));
	assert.ok(y(down, "a") > y(down, "b"));
	assert.equal(x(down, "a"), x(down, "b"));
});

test("unlinked nodes stand after the last layer", () => {
	const model = graph([["a", "b"]], ["lonely", "solo"]);
	layerGraph(model);
	assert.ok(x(model, "lonely") > x(model, "b"));
	assert.equal(x(model, "lonely"), x(model, "solo"));
	assert.notEqual(y(model, "lonely"), y(model, "solo"));
});

test("ordering keeps two parallel chains from crossing", () => {
	// a1 -> b1 and a2 -> b2, with b ids sorted the other way round.
	const model = graph([
		["a1", "z"],
		["a2", "b"],
	]);
	layerGraph(model);
	const first = Math.sign(y(model, "a1") - y(model, "a2"));
	const second = Math.sign(y(model, "z") - y(model, "b"));
	assert.equal(first, second);
});

test("an undirected graph is layered by its links too", () => {
	const model = graph(
		[
			["a", "b"],
			["b", "c"],
		],
		[],
		"undirected",
	);
	layerGraph(model);
	assert.equal(new Set(["a", "b", "c"].map((node) => x(model, node))).size, 3);
});

test("layoutGraph lays out in layers when asked, top to bottom", async () => {
	const { layoutGraph } = await import("../src/shared/ui/graph/live-layout.ts");
	const nodes = ["a", "b", "c"].map((id) => ({ id, label: id }));
	const edges = [
		{ id: "ab", from: "a", to: "b" },
		{ id: "bc", from: "b", to: "c" },
	];
	const model = layoutGraph(nodes, edges, true, (label) => label, "down");
	assert.ok(y(model, "a") > y(model, "b"));
	assert.ok(y(model, "b") > y(model, "c"));
	assert.ok(model.getNodeAttribute("b", "size") > 0);
});
