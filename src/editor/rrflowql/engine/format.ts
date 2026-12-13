/*
 * Whitespace layout for a query.
 *
 * `layout` puts each clause of the engine's grammar on its own line. It changes
 * whitespace only: every token keeps its text and its order, so a formatted
 * query is the same query to the engine. It never validates and never rewrites.
 */

import { classify } from "./classify.ts";
import { readScript } from "./script.ts";

/**
 * The clauses that start a new line. `FROM` breaks only after `SELECT`'s list,
 * since a query's first token never breaks; `ON` belongs to its `JOIN`.
 */
const LINE_BREAKS = new Set([
	"FROM",
	"LEFT",
	"JOIN",
	"AT",
	"WHERE",
	"NEAREST",
	"PROJECT",
	"GROUP",
	"HAVING",
	"ORDER",
	"LIMIT",
	"OFFSET",
	"EXPLAIN",
	"START",
]);

/**
 * `pretty` starts each clause on its own line; otherwise the query is only
 * trimmed. A query the engine would refuse is laid out the same way.
 */
export function layout(source: string, pretty = true): string {
	if (!pretty) return source.trim();
	let output = "";
	let previousEnd = 0;
	// A subquery stays on its line: only the outer query's clauses break.
	let depth = 0;
	let previous = "";
	const { tokens, comments } = classify(source);
	// Laying a query out would move its comments, so one that has any is kept.
	if (comments.length > 0) return source.trim();
	for (const token of tokens) {
		const text = source.slice(token.from, token.to);
		const gap = source.slice(previousEnd, token.from);
		const upper = text.toUpperCase();
		if (token.kind === "left_parenthesis") depth++;
		if (token.kind === "right_parenthesis") depth = Math.max(0, depth - 1);
		const breaks =
			depth === 0 &&
			token.role === "keyword" &&
			LINE_BREAKS.has(upper) &&
			// `LEFT JOIN` breaks once, before LEFT.
			!(upper === "JOIN" && previous === "LEFT");
		output += output && breaks && gap.length > 0 ? "\n" : gap;
		output += text;
		previousEnd = token.to;
		previous = token.role === "keyword" ? upper : "";
	}
	return (output + source.slice(previousEnd)).trim();
}

/** One query's span of a script and its laid-out text. */
export interface LayoutChange {
	from: number;
	to: number;
	insert: string;
}

/**
 * The changes that lay out each query of `doc`, or each one the selection
 * touches. A query with a note inside it is left as written, because laying
 * it out would move the note, and so is a transaction program, which is not
 * one query. Changes come in order and never overlap.
 */
export function layoutChanges(
	doc: string,
	selection?: { from: number; to: number },
): LayoutChange[] {
	const script = readScript(doc);
	return script.queries
		.filter((query) => !query.program)
		.filter((query) => !selection || (query.from < selection.to && query.to > selection.from))
		.filter(
			(query) => !script.notes.some((note) => note.from > query.from && note.to < query.to),
		)
		.map((query) => ({
			from: query.from,
			to: query.to,
			insert: layout(doc.slice(query.from, query.to)),
		}))
		.filter((change) => change.insert !== doc.slice(change.from, change.to));
}

/** `doc` with every query laid out; see `layoutChanges`. */
export function layoutScript(doc: string): string {
	let text = doc;
	for (const change of layoutChanges(doc).reverse()) {
		text = text.slice(0, change.from) + change.insert + text.slice(change.to);
	}
	return text;
}
