/*
 * A query script: several rrflowQL queries in one editor, with notes.
 *
 * The engine reads one query per request. A script is the console's own
 * format, as a SQL client's script is: `;` outside a string ends a query, and
 * `--` at the start of a word starts a note that runs to the end of its line.
 * Each query is sent on its own, with its `--` notes blanked: the engine would
 * skip them too, but a note may hold a `;` or a `"`, which must not split or
 * open anything. A block comment between slash-star marks is left for the
 * engine to skip. Strings follow the engine's tokenizer: a
 * `"` opens one and the next unescaped `"` closes it, across lines.
 *
 * A transaction program is one request, not one per statement: from a query
 * that reads `BEGIN` through the next one that reads `COMMIT` or `CANCEL`, the
 * queries are joined back into one, separators kept, and marked a program.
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
	/** A `BEGIN; …; COMMIT;` transaction program, sent whole as one request. */
	program?: true;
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
	return { masked: text, queries: joinPrograms(text, queries, separators), notes, separators };
}

const PROGRAM_END = new Set(["commit", "cancel"]);

/**
 * Joins each `BEGIN` … `COMMIT` or `CANCEL` run of queries into one program,
 * its separators put back. A program with no end runs to the end of the
 * script, and the engine says what is missing.
 */
function joinPrograms(masked: string, queries: ScriptQuery[], separators: number[]): ScriptQuery[] {
	const joined: ScriptQuery[] = [];
	for (let index = 0; index < queries.length; index++) {
		const first = queries[index];
		if (first.text.toLowerCase() !== "begin") {
			joined.push(first);
			continue;
		}
		let last = index;
		while (last + 1 < queries.length && !PROGRAM_END.has(queries[last].text.toLowerCase())) {
			last++;
		}
		const to = queries[last].to;
		const closing = separators.find((at) => at >= to);
		const end = closing === undefined ? to : closing + 1;
		const characters = masked.slice(first.from, end).split("");
		for (const at of separators) {
			if (at >= first.from && at < end) characters[at - first.from] = ";";
		}
		joined.push({ from: first.from, to, text: characters.join("").trimEnd(), program: true });
		index = last;
	}
	return joined;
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
