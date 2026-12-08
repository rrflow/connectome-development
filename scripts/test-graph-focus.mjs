/**
 * What hovering a node lights under each hover-focus mode, and which links
 * stay drawn (src/shared/ui/graph/focus.ts).
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import Graph from "graphology";
import { edgeShown, hoverSet, litNodes } from "../src/shared/ui/graph/focus.ts";

// a -> b -> c, d -> b, e -> f (a separate pair), g alone.
function sample(directed) {
	const graph = new Graph({ type: directed ? "directed" : "undirected" });
	for (const node of ["a", "b", "c", "d", "e", "f", "g"]) graph.addNode(node);
	graph.addEdge("a", "b");
	graph.addEdge("b", "c");
	graph.addEdge("d", "b");
	graph.addEdge("e", "f");
	return graph;
}

const sorted = (set) => (set ? [...set].sort() : set);

function focus(overrides) {
	return {
		hovered: "",
		hoverFocus: "neighbours",
		selected: null,
		highlighted: new Set(),
		changed: new Set(),
		dimUnselected: false,
		activeGroup: null,
		groupOf: new Map(),
		colors: new Map(),
		lit: null,
		...overrides,
	};
}

test("none lights everything", () => {
	assert.equal(hoverSet(sample(true), "b", "none", true), null);
});

test("neighbours lights the node and its direct links both ways", () => {
	assert.deepEqual(sorted(hoverSet(sample(true), "b", "neighbours", true)), ["a", "b", "c", "d"]);
	assert.deepEqual(sorted(hoverSet(sample(true), "c", "neighbours", true)), ["b", "c"]);
});

test("chain follows links forward and backward separately", () => {
	// From c: backward reaches b, then a and d; nothing forward.
	assert.deepEqual(sorted(hoverSet(sample(true), "c", "chain", true)), ["a", "b", "c", "d"]);
	// From a: forward reaches b and c; d points into b but is not on a's chain.
	assert.deepEqual(sorted(hoverSet(sample(true), "a", "chain", true)), ["a", "b", "c"]);
});

test("recursive lights the whole connected component", () => {
	assert.deepEqual(sorted(hoverSet(sample(true), "a", "recursive", true)), ["a", "b", "c", "d"]);
	assert.deepEqual(sorted(hoverSet(sample(true), "e", "recursive", true)), ["e", "f"]);
	assert.deepEqual(sorted(hoverSet(sample(true), "g", "recursive", true)), ["g"]);
});

test("on an undirected graph chain is the component", () => {
	assert.deepEqual(sorted(hoverSet(sample(false), "a", "chain", false)), ["a", "b", "c", "d"]);
});

test("a cycle ends", () => {
	const graph = sample(true);
	graph.addEdge("c", "a");
	assert.deepEqual(sorted(hoverSet(graph, "a", "chain", true)), ["a", "b", "c", "d"]);
});

test("an unknown node lights everything", () => {
	assert.equal(hoverSet(sample(true), "zz", "chain", true), null);
});

test("hover wins over the selection; none falls back to it", () => {
	const graph = sample(true);
	const chained = focus({
		hovered: "a",
		hoverFocus: "chain",
		selected: "e",
		dimUnselected: true,
	});
	assert.deepEqual(sorted(litNodes(graph, chained, true)), ["a", "b", "c"]);
	const quiet = focus({ hovered: "a", hoverFocus: "none", selected: "e", dimUnselected: true });
	assert.deepEqual(sorted(litNodes(graph, quiet, true)), ["e", "f"]);
	assert.equal(litNodes(graph, focus({}), true), null);
});

test("links drawn follow the mode", () => {
	const neighbours = focus({
		hovered: "b",
		hoverFocus: "neighbours",
		lit: new Set(["a", "b", "c", "d"]),
	});
	assert.equal(edgeShown(neighbours, "a", "b"), true);
	assert.equal(edgeShown(neighbours, "e", "f"), false);
	const chain = focus({ hovered: "a", hoverFocus: "chain", lit: new Set(["a", "b", "c"]) });
	assert.equal(edgeShown(chain, "b", "c"), true);
	assert.equal(edgeShown(chain, "d", "b"), false);
	assert.equal(edgeShown(focus({}), "e", "f"), true);
});
