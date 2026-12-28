/*
 * A query result drawn as a graph: the records it names and the relations
 * between them. A relation or traversal row is an edge with a record at each
 * end; a record row is a node with its values. The engine gives references as
 * plain `*_kind` / `*_id` columns and `kind:id` path steps, not as a type, so
 * this reads those columns; it never guesses a link from a value's text.
 */

import {
	endOf,
	parseReference,
	type RecordReference,
	referenceKey,
} from "../../../../rrflow/client/references.ts";
import type {
	RrdEdgeView,
	RrdGraphView,
	RrdNodeView,
	RrdQueryRowView,
} from "../../../../rrflow/session.ts";

/** Properties tried, in order, for a record's label when none is configured. */
const LABEL_FIELDS = ["name", "title", "label", "path"];
/** A label longer than this is cut, with the whole of it on hover. */
const MAX_LABEL = 40;

export interface ResultGraph {
	/** The records and relations, in the shape the shared graph canvas groups by. */
	view: RrdGraphView;
	/** Records no edge of this result reaches. */
	stray: Set<string>;
}

function label(node: RrdNodeView, labels: Record<string, string[]>): string {
	const chosen = (labels[node.kind] ?? [])
		.map((field) => node.properties[field])
		.filter((value) => value !== undefined && value !== "");
	const text =
		chosen.length > 0
			? chosen.join(" ")
			: (LABEL_FIELDS.map((field) => node.properties[field]).find(Boolean) ?? node.key);
	return text.length > MAX_LABEL ? `${text.slice(0, MAX_LABEL - 1)}…` : text;
}

/** Builds the graph of `rows`; `labels` names the properties that label each kind. */
export function resultGraph(
	rows: RrdQueryRowView[],
	labels: Record<string, string[]> = {},
): ResultGraph {
	const nodes = new Map<string, RrdNodeView>();
	const edges = new Map<string, RrdEdgeView>();
	const node = (reference: RecordReference, properties: Record<string, string> = {}) => {
		const id = referenceKey(reference);
		const existing = nodes.get(id);
		nodes.set(id, {
			id,
			kind: reference.kind,
			key: reference.id,
			label: "",
			valid_from_unix_ms: 0,
			properties: { ...existing?.properties, ...properties },
			cluster: 0,
		});
		return id;
	};

	for (const row of rows) {
		const values = row.values;
		const from = endOf(values, "from");
		const to = endOf(values, "to");
		if (from && to) {
			const kind = values.relation_kind ?? values.kind ?? "relation";
			const id = values.relation_id ?? values.id ?? row.identity;
			const edge = { id: `${kind}:${id}`, kind, from: node(from), to: node(to) };
			edges.set(edge.id, edge);
			const reached = endOf(values, "node");
			if (reached) node(reached);
			continue;
		}
		const reference = parseReference(row.identity);
		if (reference?.family === "record") node(reference, values);
	}

	for (const entry of nodes.values()) entry.label = label(entry, labels);
	const linked = new Set<string>();
	for (const edge of edges.values()) {
		linked.add(edge.from);
		linked.add(edge.to);
	}
	return {
		view: {
			valid_at_unix_ms: 0,
			known_at_cursor: 0,
			nodes: [...nodes.values()],
			edges: [...edges.values()],
			clusters: [],
		},
		stray: new Set([...nodes.keys()].filter((id) => !linked.has(id))),
	};
}

/** The reads that walk one step from a record along `relation`, both ways. */
export function expansionQueries(
	reference: RecordReference,
	relation: string,
	direction: "OUTGOING" | "INCOMING" | "BOTH",
	now = Date.now(),
): string[] {
	const start = `${reference.kind}:${JSON.stringify(reference.id)}`;
	const directions = direction === "BOTH" ? ["OUTGOING", "INCOMING"] : [direction];
	return directions.map(
		(way) =>
			`FROM traverse:${relation} START ${start} DIRECTION ${way} DEPTH 1 AT VALID ${now} KNOWN HEAD PROJECT *`,
	);
}

/** Relation kinds read to connect a result's records; more are left unread. */
export const MAX_CONNECTING_KINDS = 8;
/** Relations read per kind. */
export const CONNECTING_LIMIT = 1000;

/**
 * The reads that find relations between a result's records: one per relation
 * kind, since rrflowQL has no set operator to ask for these records' links.
 */
export function connectingQueries(relations: string[], now = Date.now()): string[] {
	return relations
		.slice(0, MAX_CONNECTING_KINDS)
		.map(
			(relation) =>
				`FROM relation:${relation} AT VALID ${now} KNOWN HEAD PROJECT * LIMIT ${CONNECTING_LIMIT}`,
		);
}

/** The relation rows whose both ends are among `records` (`kind:id`). */
export function rowsBetween(rows: RrdQueryRowView[], records: Set<string>): RrdQueryRowView[] {
	return rows.filter((row) => {
		const from = endOf(row.values, "from");
		const to = endOf(row.values, "to");
		return from && to && records.has(referenceKey(from)) && records.has(referenceKey(to));
	});
}
