/*
 * The three scripts a new console opens with, written over what this engine
 * really holds: its record kinds, relations and values, read from its schema.
 * Every query in them only reads.
 */
import type { RrdDatabaseView, RrdNodeView } from "../../../../rrflow/session.ts";

export interface StarterTab {
	name: string;
	query: string;
	variables: string;
}

/** Rows a starter reads at most; the engine's own budget still applies. */
const LIMIT = 20;
/** A name a query can spell without quoting. */
const PLAIN_NAME = /^[A-Za-z_][A-Za-z0-9_-]*$/;
/** A value a query can quote as written. */
const PLAIN_VALUE = /^[^"\\\n]{1,40}$/;

interface Example {
	node: RrdNodeView;
	field: string;
	value: string;
}

/** A record of `kind` with a short text value to filter and search by. */
function example(view: RrdDatabaseView, kind: string): Example | null {
	for (const node of view.graph.nodes) {
		if (node.kind !== kind) continue;
		for (const [field, value] of Object.entries(node.properties)) {
			if (PLAIN_NAME.test(field) && PLAIN_VALUE.test(value) && /[A-Za-z]{3}/.test(value)) {
				return { node, field, value };
			}
		}
	}
	return null;
}

function basics(kind: string | undefined, at: string, sample: Example | null): string {
	const lines = [
		"-- rrflowQL basics",
		"--",
		"-- A read names what it reads (FROM), the moment it reads it at (AT VALID",
		"-- for the world's time, KNOWN for what the engine had recorded), and what",
		"-- it returns (PROJECT). Ctrl/⌘ + Enter runs every query here; select one",
		"-- to run only that. Lines starting -- are notes and are never sent.",
	];
	if (!kind) {
		lines.push(
			"--",
			"-- This engine's schema lists no record kinds yet, so there is nothing to read.",
		);
		return `${lines.join("\n")}\n`;
	}
	lines.push(
		"",
		`-- The first ${LIMIT} ${kind} records, as the engine knows them now.`,
		`FROM record:${kind} ${at} PROJECT * LIMIT ${LIMIT};`,
		"",
		"-- The same read, with the engine's account of how it ran it: open the Plan result.",
		`FROM record:${kind} ${at} PROJECT * LIMIT ${LIMIT} EXPLAIN ANALYZE;`,
	);
	if (sample) {
		lines.push(
			"",
			`-- Only the records whose ${sample.field} is "${sample.value}".`,
			`FROM record:${kind} ${at} WHERE ${sample.field} = "${sample.value}" PROJECT * LIMIT ${LIMIT};`,
		);
	}
	lines.push(
		"",
		"-- A moment can be a variable: $at is set in Variables.",
		`FROM record:${kind} AT VALID $at KNOWN HEAD PROJECT * LIMIT ${LIMIT};`,
	);
	return `${lines.join("\n")}\n`;
}

function graph(view: RrdDatabaseView, at: string): string {
	const lines = [
		"-- Graph queries",
		"--",
		"-- A relation links one record to another. Read relations as rows, or walk",
		"-- them from a record with traverse. Switch the result to Graph to see them drawn.",
	];
	const relation = view.tables.find(
		(entry) => entry.model === "graph_relation" && PLAIN_NAME.test(entry.name),
	)?.name;
	const edge = view.graph.edges.find((entry) => entry.kind === relation) ?? view.graph.edges[0];
	const walked = edge && PLAIN_NAME.test(edge.kind) ? edge.kind : relation;
	const start = edge ? view.graph.nodes.find((node) => node.id === edge.from) : undefined;
	if (!walked) {
		lines.push(
			"--",
			"-- This engine's schema lists no relations yet, so there is nothing to walk.",
		);
		return `${lines.join("\n")}\n`;
	}
	lines.push(
		"",
		`-- Every ${walked} relation: what it links, and when it held.`,
		`FROM relation:${walked} ${at} PROJECT * LIMIT 50;`,
	);
	if (start && PLAIN_NAME.test(start.kind)) {
		const from = `${start.kind}:${JSON.stringify(start.key)}`;
		lines.push(
			"",
			`-- What ${start.label || start.key} reaches through ${walked}, up to two steps out.`,
			`FROM traverse:${walked} START ${from} DIRECTION OUTGOING DEPTH 2 ${at} PROJECT *;`,
			"",
			"-- And what reaches it.",
			`FROM traverse:${walked} START ${from} DIRECTION INCOMING DEPTH 2 ${at} PROJECT *;`,
			"",
			`-- Each ${start.kind} record beside the ${walked} relations that leave it.`,
			`FROM record:${start.kind} JOIN relation:${walked} ON id = from_id ${at} PROJECT * LIMIT ${LIMIT};`,
		);
	}
	return `${lines.join("\n")}\n`;
}

function search(kind: string | undefined, at: string, sample: Example | null): string {
	const lines = [
		"-- Search queries",
		"--",
		"-- MATCH ranks records by how well a text field matches your words (BM25)",
		"-- and returns each one's score and where the words matched. Nearest-neighbour",
		"-- vector search is in the Vectors view.",
	];
	if (kind && sample) {
		const word = sample.value.match(/[A-Za-z]{3,}/)?.[0] ?? sample.value;
		lines.push(
			"",
			`-- ${kind} records whose ${sample.field} matches "${word}", best first.`,
			`FROM record:${kind} ${at} WHERE ${sample.field} MATCH "${word}" PROJECT *;`,
		);
	}
	lines.push(
		"",
		"-- Claims: what the engine holds as true, about which subject, from whom.",
		`FROM claim ${at} PROJECT * LIMIT ${LIMIT};`,
	);
	return `${lines.join("\n")}\n`;
}

/** The starter scripts for this engine, read at `now`. */
export function starterTabs(view: RrdDatabaseView, now = Date.now()): StarterTab[] {
	const at = `AT VALID ${now} KNOWN HEAD`;
	const kind =
		view.tables.find((entry) => entry.model === "relational" && PLAIN_NAME.test(entry.name))
			?.name ?? view.graph.nodes.find((node) => PLAIN_NAME.test(node.kind))?.kind;
	const sample = kind ? example(view, kind) : null;
	const variables = JSON.stringify({ at: now }, null, "\t");
	return [
		{ name: "rrflowQL basics", query: basics(kind, at, sample), variables },
		{ name: "Graph queries", query: graph(view, at), variables: "{}" },
		{ name: "Search queries", query: search(kind, at, sample), variables: "{}" },
	];
}
