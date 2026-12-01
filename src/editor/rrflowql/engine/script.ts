/*
 * A query script: several rrflowQL queries in one editor, with notes.
 *
 * The engine reads one query per request and has no comment syntax. A script is
 * the console's own format, as a SQL client's script is: `;` outside a string
 * ends a query, and `--` at the start of a word starts a note that runs to the
 * end of its line. Each query is sent on its own, with its notes blanked, so
 * the engine only ever reads rrflowQL. Strings follow the engine's tokenizer: a
 * `"` opens one and the next unescaped `"` closes it, across lines.
 *
 * Offsets are UTF-16 code units, as editors count them. This module imports
 * nothing, so Node runs it as written.
 */

export interface ScriptRange {
	from: number;
	to: number;
}

export interface ScriptQuery extends ScriptRange {
	/** The query as the engine is sent it: its notes blanked, whitespace trimmed. */
	text: string;
}

export interface Script {
	/** The source with every note and separator blanked; offsets are unchanged. */
	masked: string;
	queries: ScriptQuery[];
	notes: ScriptRange[];
	/** Where each `;` that ends a query stands. */
	separators: number[];
}

const WHITESPACE = new Set([" ", "\t", "\n", "\f", "\r"]);

/** A note can start only where a word could: `a--b` is one word to the engine. */
const startsWord = (source: string, at: number) =>
	at === 0 || WHITESPACE.has(source[at - 1]) || source[at - 1] === ";";

export function readScript(source: string): Script {
	const masked = source.split("");
	const notes: ScriptRange[] = [];
	const separators: number[] = [];
	let cursor = 0;
	while (cursor < source.length) {
		const character = source[cursor];
		if (character === '"') {
			cursor++;
			while (cursor < source.length && source[cursor] !== '"') {
				cursor += source[cursor] === "\\" ? 2 : 1;
			}
			cursor++;
		} else if (character === "-" && source[cursor + 1] === "-" && startsWord(source, cursor)) {
			const from = cursor;
			while (cursor < source.length && source[cursor] !== "\n") {
				if (source[cursor] !== "\r") masked[cursor] = " ";
				cursor++;
			}
			notes.push({ from, to: cursor });
		} else if (character === ";") {
			separators.push(cursor);
			masked[cursor] = " ";
			cursor++;
		} else {
			cursor++;
		}
	}
	const text = masked.join("");
	const queries: ScriptQuery[] = [];
	let start = 0;
	for (const end of [...separators, source.length]) {
		const segment = text.slice(start, end);
		const query = segment.trim();
		if (query) {
			const from = start + (segment.length - segment.trimStart().length);
			queries.push({ from, to: from + query.length, text: query });
		}
		start = end + 1;
	}
	return { masked: text, queries, notes, separators };
}

/** The query `position` is in or touches, else the nearest one before it. */
export function queryAt(script: Script, position: number): ScriptQuery | null {
	let found: ScriptQuery | null = null;
	for (const query of script.queries) {
		if (query.from <= position) found = query;
		if (position <= query.to) break;
	}
	return found ?? script.queries[0] ?? null;
}
