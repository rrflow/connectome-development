/**
 * Which nodes a graph keeps lit while the pointer rests on a node, has a
 * selection, or shows highlights. Pure over a graphology graph, so
 * `scripts/test-graph-focus.mjs` checks it without a window.
 */

/** The part of a graphology graph focus reads. */
export interface FocusGraph {
	hasNode(node: string): boolean;
	neighbors(node: string): string[];
	outNeighbors(node: string): string[];
	inNeighbors(node: string): string[];
}

/**
 * What hovering a node lights: nothing changes (`none`), the node and its
 * direct links (`neighbours`), everything reached by following links forward
 * and, separately, backward (`chain`), or everything connected to it at all
 * (`recursive`). On an undirected graph `chain` and `recursive` agree.
 */
export type HoverFocus = "none" | "neighbours" | "chain" | "recursive";

export interface Focus {
	hovered: string;
	hoverFocus: HoverFocus;
	selected: string | null;
	highlighted: ReadonlySet<string>;
	changed: ReadonlySet<string>;
	dimUnselected: boolean;
	activeGroup: string | null;
	groupOf: ReadonlyMap<string, string>;
	colors: ReadonlyMap<string, string>;
	/** Nodes the focus keeps lit; `null` lights every node. */
	lit: ReadonlySet<string> | null;
}

/** Every node reached from `start` by repeatedly taking `step`, `start` included. */
function reach(start: string, step: (node: string) => string[]) {
	const seen = new Set([start]);
	const queue = [start];
	for (let index = 0; index < queue.length; index++) {
		for (const next of step(queue[index])) {
			if (!seen.has(next)) {
				seen.add(next);
				queue.push(next);
			}
		}
	}
	return seen;
}

/** The nodes hovering `node` lights under `mode`; `null` lights every node. */
export function hoverSet(
	graph: FocusGraph,
	node: string,
	mode: HoverFocus,
	directed: boolean,
): ReadonlySet<string> | null {
	if (mode === "none" || !graph.hasNode(node)) return null;
	if (mode === "neighbours") return new Set([node, ...graph.neighbors(node)]);
	if (mode === "recursive" || !directed) return reach(node, (next) => graph.neighbors(next));
	const forward = reach(node, (next) => graph.outNeighbors(next));
	const backward = reach(node, (next) => graph.inNeighbors(next));
	return new Set([...forward, ...backward]);
}

/** Hovering lights its focus set; otherwise highlights, then the selection. */
export function litNodes(graph: FocusGraph, focus: Focus, directed: boolean) {
	if (focus.hovered && focus.hoverFocus !== "none" && graph.hasNode(focus.hovered)) {
		return hoverSet(graph, focus.hovered, focus.hoverFocus, directed);
	}
	if (focus.highlighted.size > 0) {
		return new Set([...focus.highlighted, ...(focus.selected ? [focus.selected] : [])]);
	}
	if (focus.dimUnselected && focus.selected && graph.hasNode(focus.selected)) {
		return new Set([focus.selected, ...graph.neighbors(focus.selected)]);
	}
	return null;
}

/**
 * Whether a link stays drawn: under `neighbours` hover, only the hovered
 * node's own links; otherwise links whose two ends are both lit.
 */
export function edgeShown(focus: Focus, from: string, to: string) {
	if (focus.hovered && focus.hoverFocus === "neighbours") {
		return from === focus.hovered || to === focus.hovered;
	}
	return !focus.lit || (focus.lit.has(from) && focus.lit.has(to));
}
