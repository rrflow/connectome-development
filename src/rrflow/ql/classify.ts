/*
 * What place the engine's parser reads each token in.
 *
 * `classify` names each token: a keyword, a source family and kind, a field, a
 * parameter, a value. It never refuses anything. Whether a query is valid is
 * the engine's to say; its refusal, with its location, arrives with the command
 * that sent the query and `refusalRange` places it.
 */

import {
	AGGREGATES,
	ARITHMETIC,
	BARE_FAMILIES,
	CLAUSES,
	CONDITION_WORDS,
	EXPRESSION_CLAUSES,
	FAMILIES,
	KEYWORDS,
	METRICS,
	SCHEMA_KEYWORDS,
	STATEMENT_KEYWORDS,
	VALUE_WORDS,
} from "./keywords.ts";
import { type LexicalRefusal, scan, type Token, type TokenKind } from "./scan.ts";
import { type WriteStatement, writeStatement } from "./write-statement.ts";

/** The place the engine's parser reads a token in. */
export type Role =
	| "keyword"
	| "family"
	| "kind"
	| "reference"
	| "function"
	| "field"
	| "parameter"
	| "string"
	| "number"
	| "bool"
	| "null"
	| "operator"
	| "punctuation"
	| "word";

export interface ClassifiedToken extends Token {
	role: Role;
}

const COMPARISONS = new Set<TokenKind>([
	"equals",
	"not_equals",
	"less_than",
	"less_than_or_equal",
	"greater_than",
	"greater_than_or_equal",
]);

type Statement = "" | "query" | "schema" | "write" | "program";
// What a schema statement reads next.
type SchemaNext = "kind" | "model" | "kinds" | "field" | "type" | "";

/**
 * @param separators Where each `;` that ends a statement stood in a script
 * (`readScript`), blanked in `source`. A statement starts after each one, so a
 * transaction program's BEGIN, TABLE, DROP, PUT, RETIRE, MUTATE, COMMIT and
 * CANCEL are read where the engine reads them.
 */
export function classify(
	source: string,
	separators: readonly number[] = [],
): {
	tokens: ClassifiedToken[];
	refusal: LexicalRefusal | null;
	comments: { from: number; to: number }[];
} {
	const { tokens, refusal, comments } = scan(source);
	const classified: ClassifiedToken[] = [];
	let statement: Statement = "";
	let clause = "";
	// Inside `IN (...)`: a value list, not a parenthesized condition.
	let inList = false;
	// A schema statement: what it reads next, whether it drops, its `(` depth.
	let schemaNext: SchemaNext = "";
	let dropping = false;
	let depth = 0;
	// A PUT or RETIRE statement, while one is being read.
	let write: WriteStatement | null = null;
	let separator = 0;
	// The clause and list each open `(` stands in: a subquery has clauses of
	// its own, and the outer query's clause resumes after its `)`.
	const outer: { clause: string; inList: boolean }[] = [];
	for (const [index, token] of tokens.entries()) {
		const previous = classified.at(-1);
		const before = classified.at(-2);
		const next = tokens[index + 1];
		const text = source.slice(token.from, token.to);
		const upper = text.toUpperCase();
		const nextUpper =
			next?.kind === "word" ? source.slice(next.from, next.to).toUpperCase() : "";
		const word = (of: ClassifiedToken | undefined) =>
			of ? source.slice(of.from, of.to).toUpperCase() : "";
		const after = (role: Role, keyword?: string) =>
			previous?.role === role && (keyword === undefined || word(previous) === keyword);
		let starts = index === 0;
		while (separator < separators.length && separators[separator] < token.from) {
			if (!previous || separators[separator] >= previous.to) starts = true;
			separator++;
		}
		if (starts) {
			statement = "";
			clause = "";
			inList = false;
			schemaNext = "";
			write = null;
			dropping = false;
			depth = 0;
			outer.length = 0;
		}
		const valued = EXPRESSION_CLAUSES.has(clause);
		const conditional = clause === "WHERE" || clause === "HAVING";
		let role: Role;
		switch (token.kind) {
			case "string":
				role = "string";
				break;
			case "number":
				role = "number";
				break;
			case "colon":
			case "comma":
			case "star":
				role = "punctuation";
				break;
			case "word":
				if (text.startsWith("$")) {
					role = "parameter";
				} else if (starts && STATEMENT_KEYWORDS.has(upper)) {
					role = "keyword";
					statement =
						upper === "TABLE" || upper === "DROP"
							? "schema"
							: upper === "PUT" || upper === "RETIRE"
								? "write"
								: upper === "SELECT" || upper === "FROM"
									? "query"
									: "program";
					dropping = upper === "DROP";
					schemaNext = upper === "TABLE" ? "kind" : "";
					write = statement === "write" ? writeStatement() : null;
				} else if (statement === "schema") {
					role = schemaWord(upper);
				} else if (write) {
					role = write.word(token, text, classified);
				} else if (statement === "program") {
					role = "word";
				} else if (
					previous?.kind === "left_parenthesis" &&
					(upper === "FROM" || upper === "SELECT")
				) {
					// A subquery begins: its own clauses follow.
					role = "keyword";
				} else if (conditional && CONDITION_WORDS.has(upper)) {
					role = "keyword";
				} else if (valued && ARITHMETIC.has(text)) {
					role = "operator";
				} else if (valued && upper === "FN" && next?.kind === "colon") {
					// A stored function: `fn:name(argument)`.
					role = "keyword";
				} else if (
					previous?.kind === "colon" &&
					before?.role === "keyword" &&
					word(before) === "FN"
				) {
					role = "function";
				} else if (
					valued &&
					next?.kind === "left_parenthesis" &&
					!AGGREGATES.has(upper) &&
					!CONDITION_WORDS.has(upper)
				) {
					role = "function";
				} else if (
					(clause === "PROJECT" || clause === "SELECT") &&
					AGGREGATES.has(upper) &&
					next?.kind === "left_parenthesis"
				) {
					role = "keyword";
				} else if (
					previous?.kind === "left_parenthesis" &&
					before?.role === "keyword" &&
					AGGREGATES.has(word(before))
				) {
					role = "field";
				} else if (
					upper === "AS" &&
					(previous?.kind === "right_parenthesis" ||
						((clause === "PROJECT" || clause === "SELECT") &&
							previous?.kind !== "comma" &&
							!after("keyword", clause)))
				) {
					role = "keyword";
				} else if (after("keyword", "AS")) {
					role = "field";
				} else if (
					inList &&
					(previous?.kind === "left_parenthesis" || previous?.kind === "comma") &&
					VALUE_WORDS.includes(upper)
				) {
					role = upper === "NULL" ? "null" : "bool";
				} else if (after("keyword", "FROM") || after("keyword", "JOIN")) {
					const family = text.toLowerCase();
					role = FAMILIES.has(family) || BARE_FAMILIES.has(family) ? "family" : "word";
				} else if (previous?.kind === "colon" && before?.role === "family") {
					role = "kind";
				} else if (
					after("keyword", "START") &&
					upper === "EACH" &&
					next?.kind !== "colon"
				) {
					role = "keyword";
				} else if (after("keyword", "EACH") || after("keyword", "STEP")) {
					role = "kind";
				} else if (
					after("keyword", "START") ||
					(after("keyword", "TO") &&
						(clause === "FROM" || clause === "START" || clause === "NEAREST")) ||
					(previous?.kind === "colon" && before?.role === "reference")
				) {
					role = "reference";
				} else if (
					after("keyword", "WHERE") ||
					after("keyword", "AND") ||
					after("keyword", "OR") ||
					after("keyword", "NOT") ||
					after("keyword", "HAVING") ||
					(valued && previous?.kind === "left_parenthesis" && !inList) ||
					after("keyword", "BY") ||
					((clause === "ORDER" || clause === "GROUP") && previous?.kind === "comma") ||
					after("keyword", "ON") ||
					(clause === "ON" && previous?.kind === "equals") ||
					after("keyword", "PROJECT") ||
					after("keyword", "SELECT") ||
					((clause === "PROJECT" || clause === "SELECT") && previous?.kind === "comma") ||
					after("keyword", "FUSE")
				) {
					role = "field";
				} else if (valued && previous?.role === "operator" && VALUE_WORDS.includes(upper)) {
					role = upper === "NULL" ? "null" : "bool";
				} else if (upper === "LEFT" && clause === "FROM") {
					role = nextUpper === "JOIN" ? "keyword" : "word";
				} else if (
					(conditional || clause === "NEAREST") &&
					previous?.role === "field" &&
					upper === "MATCH"
				) {
					role = "operator";
				} else if (
					previous?.role === "operator" &&
					word(previous) === "MATCH" &&
					(upper === "ALL" || upper === "ANY")
				) {
					role = "operator";
				} else if (upper === "GROUP") {
					role = nextUpper === "BY" ? "keyword" : "word";
				} else if (upper === "EDGE") {
					role = nextUpper === "WHERE" ? "keyword" : "word";
				} else if (METRICS.has(upper)) {
					role = after("keyword", "METRIC") ? "keyword" : "word";
				} else if (KEYWORDS.has(upper)) {
					role = "keyword";
				} else {
					// The other side of a comparison or of arithmetic: a field.
					const operand =
						valued &&
						(previous?.role === "operator" || previous?.kind === "star") &&
						!(
							word(previous) === "MATCH" ||
							word(previous) === "ALL" ||
							word(previous) === "ANY"
						);
					role = operand ? "field" : "word";
				}
				break;
			default:
				role = COMPARISONS.has(token.kind) ? "operator" : "punctuation";
		}
		if (statement === "schema") {
			if (token.kind === "left_parenthesis") {
				depth++;
				schemaNext = "field";
			} else if (token.kind === "right_parenthesis") {
				depth = Math.max(0, depth - 1);
				schemaNext = "";
			} else if (token.kind === "comma" && depth > 0) {
				schemaNext = "field";
			}
		} else if (write) {
			write.mark(token);
		} else if (role === "keyword" && CLAUSES.has(upper)) {
			clause = upper;
		}
		const lined = statement === "schema" || statement === "write";
		if (!lined && token.kind === "left_parenthesis") {
			outer.push({ clause, inList });
			// `IN (` opens a list of values unless a subquery begins in it.
			inList = after("keyword", "IN") && nextUpper !== "FROM" && nextUpper !== "SELECT";
		} else if (!lined && token.kind === "right_parenthesis") {
			const resumed = outer.pop();
			clause = resumed?.clause ?? clause;
			inList = resumed?.inList ?? false;
		}
		classified.push({ ...token, role });
	}
	return { tokens: classified, refusal, comments };

	// A word of a TABLE or DROP TABLE statement, read in the order schema.rs reads it.
	function schemaWord(upper: string): Role {
		switch (schemaNext) {
			case "kind":
				schemaNext = dropping ? "" : "model";
				return "kind";
			case "model":
				schemaNext = "";
				return "family";
			case "field":
				schemaNext = "type";
				return "field";
			case "type":
				schemaNext = "";
				return "family";
			case "kinds":
				if (upper === "TO") {
					return "keyword";
				}
				if (upper === "|") return "punctuation";
				if (upper === "UNIQUE" || upper === "MAX" || upper === "OPEN") {
					schemaNext = "";
					return "keyword";
				}
				return "kind";
		}
		if (upper === "TABLE") {
			schemaNext = "kind";
			return "keyword";
		}
		if (depth === 0 && (upper === "FROM" || upper === "TO")) {
			schemaNext = "kinds";
			return "keyword";
		}
		return SCHEMA_KEYWORDS.has(upper) ? "keyword" : "word";
	}
}
