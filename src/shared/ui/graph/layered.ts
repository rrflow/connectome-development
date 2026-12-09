import type { LayoutGraph } from "./live-layout";

/** Which way links point in a layered drawing. */
export type LayerDirection = "right" | "left" | "down";

/** Gap between layers, in graph units; wide because labels run sideways. */
const LAYER_GAP = 3;
/** Gap between neighbours in one layer. */
const NODE_GAP = 1;
/** Up and down sweeps that reorder each layer by its neighbours' positions. */
const ORDER_SWEEPS = 4;
/** Unlinked nodes stand in columns of at most this many, after the last layer. */
const UNLINKED_PER_COLUMN = 12;

/**
 * The links to lay out as a directed acyclic graph: self loops dropped, and
 * every link that closes a cycle (found by a depth-first walk in id order)
 * turned round, so the walk's order decides and the result is stable.
 */
function acyclicLinks(model: LayoutGraph): Map<string, Set<string>> {
	const outOf = (node: string) =>
		(model.type === "undirected" ? model.neighbors(node) : model.outNeighbors(node)).sort();
	const next = new Map<string, Set<string>>();
	for (const node of model.nodes()) next.set(node, new Set());
	const state = new Map<string, "open" | "done">();
	const nodes = model.nodes().sort();
	const visit = (start: string) => {
		const stack: { node: string; out: string[]; index: number }[] = [
			{ node: start, out: outOf(start), index: 0 },
		];
		state.set(start, "open");
		while (stack.length > 0) {
			const frame = stack[stack.length - 1];
			if (frame.index >= frame.out.length) {
				state.set(frame.node, "done");
				stack.pop();
				continue;
			}
			const target = frame.out[frame.index];
			frame.index += 1;
			if (target === frame.node) continue;
			const seen = state.get(target);
			if (seen === "open") {
				// A link back into the open walk closes a cycle: draw it the other way.
				next.get(target)?.add(frame.node);
			} else {
				next.get(frame.node)?.add(target);
				if (seen === undefined) {
					state.set(target, "open");
					stack.push({ node: target, out: outOf(target), index: 0 });
				}
			}
		}
	};
	for (const node of nodes) if (!state.has(node)) visit(node);
	return next;
}

/** Each linked node's layer: the longest path that reaches it from a node nothing points to. */
function assignLayers(nodes: string[], next: Map<string, Set<string>>): Map<string, number> {
	const incoming = new Map<string, number>(nodes.map((node) => [node, 0]));
	for (const node of nodes) {
		for (const target of next.get(node) ?? []) {
			incoming.set(target, (incoming.get(target) ?? 0) + 1);
		}
	}
	const layer = new Map<string, number>();
	const ready = nodes.filter((node) => incoming.get(node) === 0);
	for (const node of ready) layer.set(node, 0);
	while (ready.length > 0) {
		const node = ready.shift() as string;
		for (const target of next.get(node) ?? []) {
			layer.set(target, Math.max(layer.get(target) ?? 0, (layer.get(node) ?? 0) + 1));
			const left = (incoming.get(target) ?? 0) - 1;
			incoming.set(target, left);
			if (left === 0) ready.push(target);
		}
	}
	return layer;
}

/** Mean position of a node's neighbours in the layer beside it; its own when it has none. */
function barycenter(
	neighbours: Iterable<string>,
	position: Map<string, number>,
	own: number,
): number {
	let sum = 0;
	let count = 0;
	for (const neighbour of neighbours) {
		const at = position.get(neighbour);
		if (at === undefined) continue;
		sum += at;
		count += 1;
	}
	return count === 0 ? own : sum / count;
}

/**
 * Lays the graph out in layers along its links, in place: a node nothing
 * points to starts the first layer, each link steps one layer on, and nodes
 * within a layer are ordered to keep links from crossing. Unlinked nodes
 * stand in columns after the last layer.
 */
export function layerGraph(model: LayoutGraph, direction: LayerDirection = "right") {
	const linked = model.nodes().filter((node) => model.neighbors(node).some((n) => n !== node));
	const isLinked = new Set(linked);
	const unlinked = model
		.nodes()
		.filter((node) => !isLinked.has(node))
		.sort();
	const next = acyclicLinks(model);
	const previous = new Map<string, Set<string>>(linked.map((node) => [node, new Set()]));
	for (const [from, targets] of next) {
		for (const to of targets) previous.get(to)?.add(from);
	}
	const layer = assignLayers(linked.sort(), next);

	const layers: string[][] = [];
	for (const node of linked) {
		const index = layer.get(node) ?? 0;
		layers[index] ??= [];
		layers[index].push(node);
	}
	const position = new Map<string, number>();
	const place = (row: string[]) => {
		for (const [index, node] of row.entries()) position.set(node, index);
	};
	for (const row of layers) place(row);
	for (let sweep = 0; sweep < ORDER_SWEEPS; sweep += 1) {
		const down = sweep % 2 === 0;
		const order = down ? layers.slice(1) : layers.slice(0, -1).reverse();
		for (const row of order) {
			const weight = new Map(
				row.map((node) => [
					node,
					barycenter(
						(down ? previous : next).get(node) ?? [],
						position,
						position.get(node) ?? 0,
					),
				]),
			);
			row.sort((a, b) => (weight.get(a) ?? 0) - (weight.get(b) ?? 0) || a.localeCompare(b));
			place(row);
		}
	}

	const set = (node: string, along: number, across: number) => {
		const x = direction === "down" ? across : direction === "left" ? -along : along;
		// sigma draws a larger y higher up, so a downward drawing counts y down.
		const y = direction === "down" ? -along : -across;
		model.setNodeAttribute(node, "x", x);
		model.setNodeAttribute(node, "y", y);
	};
	for (const [index, row] of layers.entries()) {
		for (const [at, node] of row.entries()) {
			set(node, index * LAYER_GAP, (at - (row.length - 1) / 2) * NODE_GAP);
		}
	}
	const after = layers.length;
	unlinked.forEach((node, index) => {
		const column = Math.floor(index / UNLINKED_PER_COLUMN);
		const at = index % UNLINKED_PER_COLUMN;
		const height = Math.min(UNLINKED_PER_COLUMN, unlinked.length) - 1;
		set(node, (after + column) * LAYER_GAP, (at - height / 2) * NODE_GAP);
	});
}
