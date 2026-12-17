/**
 * The graph picture: every node and edge is drawn wherever the screen is,
 * labels are escaped, arrows point the right way, and large graphs keep
 * their labels to the most linked nodes.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
	escapeXml,
	graphSvg,
	MAX_SNAPSHOT_LABELS,
	SNAPSHOT_PADDING,
} from "../src/shared/ui/graph/snapshot/snapshot.ts";

const colors = { background: "#fff", edge: "#ccc", label: "#111", muted: "#666" };
const base = {
	directed: true,
	curved: false,
	title: "Schema: 3 nodes, 2 edges",
	legend: [{ label: "record", color: "#7048e8", count: 3 }],
	colors,
	font: "'Inter', sans-serif",
};
const node = (id, x, y, size = 5, label = id) => ({ id, label, x, y, size, color: "#7048e8" });

const count = (text, pattern) => (text.match(pattern) ?? []).length;

test("every node and edge is drawn, and the picture holds them all", () => {
	const shot = graphSvg({
		...base,
		nodes: [node("a", -10, 0), node("b", 10, 0), node("c", 0, 20)],
		edges: [
			{ from: "a", to: "b" },
			{ from: "b", to: "c" },
			{ from: "a", to: "missing" },
		],
	});
	assert.equal(count(shot.svg, /<circle cx=/g), 3 + 1, "three nodes and one legend swatch");
	assert.equal(count(shot.svg, /<line /g), 2, "an edge to a node not drawn is left out");
	assert.equal(count(shot.svg, /marker-end="url\(#arrow\)"/g), 2);
	assert.equal(shot.labelled, 3);
	for (const [, x, y] of shot.svg.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)" r="5"/g)) {
		assert.ok(Number(x) >= SNAPSHOT_PADDING && Number(x) <= shot.width - SNAPSHOT_PADDING);
		assert.ok(Number(y) >= SNAPSHOT_PADDING && Number(y) <= shot.height - SNAPSHOT_PADDING);
	}
	assert.match(shot.svg, new RegExp(`width="${shot.width}" height="${shot.height}"`));
});

test("graph y grows upward, as the canvas draws it", () => {
	const shot = graphSvg({ ...base, nodes: [node("low", 0, 0), node("high", 0, 100)], edges: [] });
	const y = Object.fromEntries(
		[
			...shot.svg.matchAll(
				/<circle cx="[\d.]+" cy="([\d.]+)" r="5" fill="[^"]+"><title>(\w+)/g,
			),
		].map(([, cy, id]) => [id, Number(cy)]),
	);
	assert.ok(y.high < y.low);
});

test("an arrow stops at its target's rim", () => {
	const shot = graphSvg({
		...base,
		nodes: [node("a", 0, 0, 5), node("b", 100, 0, 10)],
		edges: [{ from: "a", to: "b" }],
	});
	const [, x1, x2] = shot.svg.match(/<line x1="([\d.]+)" y1="[\d.]+" x2="([\d.]+)"/);
	const b = Number(shot.svg.match(/<circle cx="([\d.]+)" cy="[\d.]+" r="10"/)[1]);
	assert.ok(Number(x2) > Number(x1));
	assert.equal(Number((b - Number(x2)).toFixed(2)), 10);
	const undirected = graphSvg({
		...base,
		directed: false,
		nodes: [node("a", 0, 0), node("b", 1, 0)],
		edges: [{ from: "a", to: "b" }],
	});
	assert.doesNotMatch(undirected.svg, /marker-end/);
});

test("curved edges and self-loops are paths", () => {
	const shot = graphSvg({
		...base,
		curved: true,
		nodes: [node("a", 0, 0), node("b", 10, 0)],
		edges: [
			{ from: "a", to: "b" },
			{ from: "a", to: "a" },
		],
	});
	assert.equal(count(shot.svg, /<path d="M[\d.]+ [\d.]+ Q/g), 1);
	assert.equal(count(shot.svg, /<path d="M[\d.]+ [\d.]+ c /g), 1);
});

test("labels, titles and colors are escaped", () => {
	assert.equal(escapeXml(`<a & "b" 'c'>`), "&lt;a &amp; &quot;b&quot; &apos;c&apos;&gt;");
	const shot = graphSvg({
		...base,
		title: "x<y>",
		nodes: [node("n", 0, 0, 5, `</text><script>alert(1)</script>`)],
		edges: [],
	});
	assert.doesNotMatch(shot.svg, /<script>/);
	assert.match(shot.svg, /&lt;\/text&gt;&lt;script&gt;/);
	assert.match(shot.svg, /x&lt;y&gt;/);
	assert.match(shot.svg, /font-family="&apos;Inter&apos;, sans-serif"/);
});

test("a large graph labels only its most linked nodes and still draws every node", () => {
	const nodes = Array.from({ length: 400 }, (_, i) =>
		node(`n${i}`, i % 20, Math.floor(i / 20), 3 + (i % 7)),
	);
	const shot = graphSvg({ ...base, nodes, edges: [] });
	assert.equal(shot.labelled, MAX_SNAPSHOT_LABELS);
	assert.equal(count(shot.svg, /<title>/g), 400);
	const labelled = [...shot.svg.matchAll(/<text x="[\d.]+" y="[\d.]+">(n\d+)<\/text>/g)].map(
		([, id]) => id,
	);
	const smallest = Math.min(...labelled.map((id) => 3 + (Number(id.slice(1)) % 7)));
	assert.ok(smallest >= 7, "the largest nodes carry the labels");
});

test("an empty or one-node graph still makes a valid picture", () => {
	const empty = graphSvg({ ...base, legend: [], nodes: [], edges: [] });
	assert.ok(empty.width >= 320 && empty.height > 0);
	const one = graphSvg({ ...base, nodes: [node("only", 5, 5)], edges: [] });
	assert.equal(count(one.svg, /<title>/g), 1);
	assert.doesNotMatch(one.svg, /NaN|Infinity/);
});

test("the drawing is framed on its nodes, not on the layout's origin", () => {
	const far = graphSvg({
		...base,
		legend: [],
		nodes: [node("a", 1000, 1000), node("b", 1010, 1000)],
		edges: [],
	});
	const near = graphSvg({
		...base,
		legend: [],
		nodes: [node("a", 0, 0), node("b", 10, 0)],
		edges: [],
	});
	assert.equal(far.width, near.width);
	assert.equal(far.height, near.height);
	const big = Array.from({ length: 200_000 }, (_, i) => node(`n${i}`, i, i % 100));
	assert.ok(graphSvg({ ...base, nodes: big, edges: [] }).width > 0);
});
