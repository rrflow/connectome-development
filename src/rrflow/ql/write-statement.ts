/*
 * The words of a PUT or RETIRE statement, in the order the engine reads them
 * (`rrflow/ql/src/syntax/mutation/parse.rs`): what it writes, the address,
 * each end of a relation, the times, then the fields and their values
 * (`syntax/schema/parameter.rs`). Like `classify`, it refuses nothing.
 */

import type { ClassifiedToken, Role } from "./classify.ts";
import { WRITE_FAMILIES, WRITE_KEYWORDS } from "./keywords.ts";
import type { Token } from "./scan.ts";

// What the statement reads next.
type Next = "family" | "reference" | "field" | "";
/** A decimal as a field's value is written: `0.5`, `-0.5`. */
const DECIMAL = /^-?[0-9]+\.[0-9]+$/;
/** The rest of a decimal after the whole number the tokenizer split off: `.5`. */
const FRACTION = /^\.[0-9]+$/;

export interface WriteStatement {
	/** The place of a word, given the statement's tokens read before it. */
	word(token: Token, text: string, read: readonly ClassifiedToken[]): Role;
	/** A token that is no word: a parenthesis or a comma moves the place. */
	mark(token: Token): void;
}

/** Reads one statement from the word after its PUT or RETIRE. */
export function writeStatement(): WriteStatement {
	let next: Next = "family";
	// 1 inside the field list, more inside a list or a map there.
	let depth = 0;
	return {
		word(token, text, read) {
			const reading = next;
			next = "";
			const upper = text.toUpperCase();
			if (reading === "family") {
				if (!WRITE_FAMILIES.has(text.toLowerCase())) return "word";
				next = "reference";
				return "family";
			}
			// `kind:id`: the kind where an address is due, and the id after its colon.
			const previous = read.at(-1);
			if (
				reading === "reference" ||
				(previous?.kind === "colon" && read.at(-2)?.role === "reference")
			) {
				return "reference";
			}
			if (reading === "field") return "field";
			if (depth === 0) {
				if (!WRITE_KEYWORDS.has(upper)) return "word";
				if (upper === "FROM" || upper === "TO") next = "reference";
				return "keyword";
			}
			// A field's value: the engine reads `true`, `false` and `null` in lower case.
			if (text === "true" || text === "false") return "bool";
			if (text === "null") return "null";
			if (upper === "MAP") return "keyword";
			// The tokenizer ends a whole number at its last digit, so `0.5` is `0` and `.5`.
			const fraction =
				FRACTION.test(text) && previous?.kind === "number" && previous.to === token.from;
			return DECIMAL.test(text) || fraction ? "number" : "word";
		},
		mark(token) {
			if (token.kind === "left_parenthesis") {
				// The first `(` opens the field list; one inside it opens a list or a map.
				next = depth === 0 ? "field" : "";
				depth++;
			} else if (token.kind === "right_parenthesis") {
				depth = Math.max(0, depth - 1);
				next = "";
			} else if (token.kind === "comma") {
				next = depth === 1 ? "field" : "";
			}
		},
	};
}
