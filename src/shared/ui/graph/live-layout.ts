import Graph from "graphology";
import { circular } from "graphology-layout";
import forceAtlas2 from "graphology-layout-forceatlas2";
import { type LayerDirection, layerGraph } from "./layered.ts";

/**
 * A node drawn as a card beside it instead of a one-line label: its name, then
 * a line per entry, in a solid or dashed border.
 */
export interface NodeCard {
	lines: string[];
	dashed?: boolean;
}

export interface NodeAttributes {
	label: string;
	card?: NodeCard;
	x: number;
	y: number;
	size: number;
	color: string;
}

export interface EdgeAttributes {
	weight: number;
	size: number;
}

export type LayoutGraph = Graph<NodeAttributes, EdgeAttributes>;

/** How a drawing is arranged: ForceAtlas2 ("spaced") or layers along its links. */
export type Arrangement = "spaced" | LayerDirection;

/** A node to draw: its id, its one-line label and, optionally, a card. */
export interface CanvasNode {
	id: string;
	label: string;
	card?: NodeCard;
}

const sameCard = (a?: NodeCard, b?: NodeCard) =>
	a === b ||
	(a !== undefined &&
		b !== undefined &&
		a.dashed === b.dashed &&
		a.lines.length === b.lines.length &&
		a.lines.every((line, i) => line === b.lines[i]));

interface LiveEdge {
	id: string;
	from: string;
	to: string;
	weight?: number;
}

/** More new nodes than this share of those drawn is a new picture, not an update. */
const MAX_NEW_SHARE = 0.5;
/** A small graph can always take this many new nodes in place. */
const MIN_NEW_IN_PLACE = 8;
/** How far from its neighbours a new node lands, as a share of the drawing's span. */
const SEED_SPREAD = 0.04;

export function nodeSize(degree: number): number {
	return 3 + 2 * Math.log2(1 + degree);
}

/** A stable angle for an id, so the same change always lands in the same place. */
function angleOf(id: string): number {
	let hash = 2166136261;
	for (let index = 0; index < id.length; index += 1) {
		hash = Math.imul(hash ^ id.charCodeAt(index), 16777619);
	}
	return ((hash >>> 0) / 4294967296) * 2 * Math.PI;
}

/**
 * Brings a drawn graph up to date without moving what is already there, so a
 * reader keeps their place while the data changes. Returns false, leaving the
 * graph untouched, when so much is new that a fresh layout is the honest answer.
 * Safe to run twice with the same input.
 */
export function reconcileGraph(
	model: LayoutGraph,
	nodes: readonly CanvasNode[],
	edges: readonly LiveEdge[],
	labelOf: (label: string) => string,
): boolean {
	const added = nodes.filter((node) => !model.hasNode(node.id));
	if (
		model.order === 0 ||
		added.length > Math.max(MIN_NEW_IN_PLACE, model.order * MAX_NEW_SHARE)
	) {
		return false;
	}

	let minX = Number.POSITIVE_INFINITY;
	let maxX = Number.NEGATIVE_INFINITY;
	let minY = Number.POSITIVE_INFINITY;
	let maxY = Number.NEGATIVE_INFINITY;
	model.forEachNode((_, { x, y }) => {
		minX = Math.min(minX, x);
		maxX = Math.max(maxX, x);
		minY = Math.min(minY, y);
		maxY = Math.max(maxY, y);
	});
	const center = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
	const reach = Math.max(maxX - minX, maxY - minY, 1) * SEED_SPREAD;

	const wantedNodes = new Set(nodes.map((node) => node.id));
	for (const node of model.nodes()) {
		if (!wantedNodes.has(node)) model.dropNode(node);
	}
	const wantedEdges = new Set(edges.map((edge) => edge.id));
	for (const edge of model.edges()) {
		if (!wantedEdges.has(edge)) model.dropEdge(edge);
	}

	const newNodes = new Set(added.map((node) => node.id));
	for (const node of added) {
		model.addNode(node.id, {
			label: labelOf(node.label),
			card: node.card,
			x: center.x,
			y: center.y,
			size: 3,
			color: "",
		});
	}
	for (const edge of edges) {
		if (!model.hasEdge(edge.id) && model.hasNode(edge.from) && model.hasNode(edge.to)) {
			model.addEdgeWithKey(edge.id, edge.from, edge.to, {
				weight: edge.weight ?? 1,
				size: 1,
			});
		}
	}

	for (const id of newNodes) {
		const anchors = model.neighbors(id).filter((neighbour) => !newNodes.has(neighbour));
		const origin =
			anchors.length === 0
				? center
				: {
						x:
							anchors.reduce((sum, a) => sum + model.getNodeAttribute(a, "x"), 0) /
							anchors.length,
						y:
							anchors.reduce((sum, a) => sum + model.getNodeAttribute(a, "y"), 0) /
							anchors.length,
					};
		const angle = angleOf(id);
		model.setNodeAttribute(id, "x", origin.x + Math.cos(angle) * reach);
		model.setNodeAttribute(id, "y", origin.y + Math.sin(angle) * reach);
	}

	for (const node of nodes) {
		const label = labelOf(node.label);
		if (model.getNodeAttribute(node.id, "label") !== label) {
			model.setNodeAttribute(node.id, "label", label);
		}
		if (!sameCard(model.getNodeAttribute(node.id, "card"), node.card)) {
			model.setNodeAttribute(node.id, "card", node.card);
		}
	}
	// No attribute hint: sigma would answer one with a partial repaint, and that
	// throws for the nodes added above, which it has not indexed yet.
	model.updateEachNodeAttributes((id, attributes) => ({
		...attributes,
		size: nodeSize(model.degree(id)),
	}));
	return true;
}

/** Iterations of ForceAtlas2 applied before the first frame; the graph is static afterwards. */
const LAYOUT_ITERATIONS = 300;
/** Barnes-Hut approximation pays off once the graph is this large. */
const BARNES_HUT_THRESHOLD = 500;
/**
 * LinLog attraction with strong gravity keeps clusters visibly apart and
 * unlinked records near the middle. On RRFlow's own 271-document engram it
 * removed every overlapping node (300 before) and doubled the median gap.
 */
const LAYOUT_SETTINGS = { linLogMode: true, strongGravityMode: true, gravity: 1 } as const;

/**
 * A fresh layout of nodes and edges, ForceAtlas2 or layered: node size
 * follows degree, and an edge to a node that is not drawn is left out. The
 * canvas and the saved picture both draw from this.
 */
export function layoutGraph(
	nodes: readonly CanvasNode[],
	edges: readonly LiveEdge[],
	directed: boolean,
	labelOf: (label: string) => string,
	arrangement: Arrangement = "spaced",
): LayoutGraph {
	const model = new Graph<NodeAttributes, EdgeAttributes>({
		multi: true,
		type: directed ? "directed" : "undirected",
		allowSelfLoops: true,
	});
	for (const node of nodes) {
		model.addNode(node.id, {
			label: labelOf(node.label),
			card: node.card,
			x: 0,
			y: 0,
			size: 3,
			color: "",
		});
	}
	for (const edge of edges) {
		if (model.hasNode(edge.from) && model.hasNode(edge.to)) {
			model.addEdgeWithKey(edge.id, edge.from, edge.to, {
				weight: edge.weight ?? 1,
				size: 1,
			});
		}
	}
	model.forEachNode((node) => {
		model.setNodeAttribute(node, "size", nodeSize(model.degree(node)));
	});
	if (model.order > 0 && arrangement !== "spaced") {
		layerGraph(model, arrangement);
	} else if (model.order > 0) {
		circular.assign(model);
		forceAtlas2.assign(model, {
			iterations: LAYOUT_ITERATIONS,
			settings: {
				...forceAtlas2.inferSettings(model),
				...LAYOUT_SETTINGS,
				barnesHutOptimize: model.order > BARNES_HUT_THRESHOLD,
				edgeWeightInfluence: 1,
			},
		});
	}
	return model;
}
