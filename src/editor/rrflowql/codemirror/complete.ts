import type { CompletionSource } from "@codemirror/autocomplete";
import type { Extension } from "@codemirror/state";
import { FAMILIES, FUNCTIONS } from "../../../rrflow/ql/keywords.ts";
import { rrflowqlLanguage } from "./language.ts";

/** After `FROM` or `JOIN`: the family being typed. */
const FAMILY = /\b(?:from|join)\s+(\w*)$/i;
/** After `family:`: the kind being typed. */
const KIND = /\b(?:from|join)\s+(\w+):([\w.-]*)$/i;
/** A PUT or RETIRE statement: its `FROM` and `TO` name records, not sources. */
const WRITE = /^\s*(?:put|retire)\b/i;
/** How far back a source can start; a source is one short word pair. */
const LOOK_BEHIND = 256;

/**
 * Completes what a query reads from: the source family after `FROM` or `JOIN`,
 * then the kinds the engine's schema lists for that family. Nothing is offered
 * inside a write statement.
 *
 * @param kinds The kinds per family, read when a completion is asked for.
 */
export function sourceCompletions(
	kinds: () => Record<string, string[]>,
	enabled: () => boolean = () => true,
): CompletionSource {
	return (context) => {
		if (!enabled()) return null;
		const from = Math.max(0, context.pos - LOOK_BEHIND);
		const before = context.state.sliceDoc(from, context.pos);
		if (WRITE.test(before.slice(before.lastIndexOf(";") + 1))) return null;
		const kind = KIND.exec(before);
		if (kind) {
			const names = kinds()[kind[1].toLowerCase()] ?? [];
			return {
				from: context.pos - kind[2].length,
				validFor: /^[\w.-]*$/,
				options: names.map((label) => ({ label, type: "class" })),
			};
		}
		const family = FAMILY.exec(before);
		if (family) {
			return {
				from: context.pos - family[1].length,
				validFor: /^\w*$/,
				options: [...FAMILIES].map((label) => ({
					label,
					type: "type",
					apply: `${label}:`,
				})),
			};
		}
		return null;
	};
}

/**
 * The source completion as an editor extension.
 *
 * @param enabled Whether to offer anything, read when a completion is asked for.
 */
export const rrflowqlSourceCompletion = (
	kinds: () => Record<string, string[]>,
	enabled?: () => boolean,
): Extension => rrflowqlLanguage.data.of({ autocomplete: sourceCompletions(kinds, enabled) });

/**
 * Completes `$name` with the parameters that have a value.
 *
 * @param names The parameter names, without `$`, read when asked.
 */
export function parameterCompletions(
	names: () => string[],
	enabled: () => boolean = () => true,
): CompletionSource {
	return (context) => {
		if (!enabled()) return null;
		const match = context.matchBefore(/\$[\w.]*/);
		if (!match) return null;
		return {
			from: match.from,
			validFor: /^\$[\w.]*$/,
			options: names().map((name) => ({ label: `$${name}`, type: "variable" })),
		};
	};
}

/**
 * The parameter completion as an editor extension.
 *
 * @param enabled Whether to offer anything, read when a completion is asked for.
 */
export const rrflowqlParameterCompletion = (
	names: () => string[],
	enabled?: () => boolean,
): Extension => rrflowqlLanguage.data.of({ autocomplete: parameterCompletions(names, enabled) });

/**
 * Completes `fn:` with the project's own functions, ready for their argument.
 *
 * @param names The functions a query may call, read when asked.
 */
export function functionCompletions(names: () => string[]): CompletionSource {
	return (context) => {
		const match = context.matchBefore(/\bfn:[\w.-]*/);
		if (!match) return null;
		return {
			from: match.from,
			validFor: /^fn:[\w.-]*$/,
			options: names().map((name) => ({
				label: `fn:${name}`,
				type: "function",
				apply: `fn:${name}(`,
			})),
		};
	};
}

/** The completion of the project's own functions as an editor extension. */
export const rrflowqlFunctionCompletion = (names: () => string[]): Extension =>
	rrflowqlLanguage.data.of({ autocomplete: functionCompletions(names) });

/**
 * Where a field name can be typed: after WHERE, HAVING, AND, OR, NOT, PROJECT,
 * SELECT, BY or ON, a comma, `(`, a comparison, or an arithmetic operator.
 */
const FIELD =
	/(?:(?<![\w:.-])(?:where|having|and|or|not|project|select|by|on)\s+|,\s*|\(\s*|[=<>]\s*|\s[-+*/%]\s+)([\w.]*)$/i;
/** Where a function can be called: not after ON or BY, which take a field. */
const CALLABLE = /(?:(?<![\w:.-])(?:by|on)\s+)[\w.]*$/i;
/** Each source a query names. */
const SOURCE = /\b(?:from|join)\s+(\w+):([\w.-]+)/gi;
/** How far back a query's sources are looked for. */
const QUERY_LOOK_BEHIND = 4096;

/**
 * The field names to offer at the end of `before`, and how many characters of
 * a name are already typed, or null where no field name goes. `before` is the
 * text up to the cursor; only the query it ends in (after the last `;`) counts.
 */
export function fieldsAt(
	before: string,
	fields: Record<string, string[]>,
): { typed: number; names: string[]; functions: string[] } | null {
	const query = before.slice(before.lastIndexOf(";") + 1);
	const at = FIELD.exec(query);
	if (!at) return null;
	const names = new Set<string>();
	for (const source of query.matchAll(SOURCE)) {
		for (const name of fields[`${source[1].toLowerCase()}:${source[2]}`] ?? []) names.add(name);
	}
	if (names.size === 0) return null;
	return {
		typed: at[1].length,
		names: [...names],
		functions: CALLABLE.test(query) ? [] : [...FUNCTIONS],
	};
}

/**
 * Completes field names inside a query: after WHERE, HAVING, AND, OR, NOT,
 * PROJECT, ORDER BY or ON, after a comma, an operator, and inside `(`, from
 * the sources the query reads; and the language's functions where a value goes.
 *
 * @param fields The fields per `family:kind`, read when a completion is asked for.
 */
export const rrflowqlFieldCompletion = (fields: () => Record<string, string[]>): Extension => {
	const autocomplete: CompletionSource = (context) => {
		const from = Math.max(0, context.pos - QUERY_LOOK_BEHIND);
		const found = fieldsAt(context.state.sliceDoc(from, context.pos), fields());
		if (!found) return null;
		return {
			from: context.pos - found.typed,
			validFor: /^[\w.]*$/,
			options: [
				...found.names.map((label) => ({ label, type: "property" })),
				...found.functions.map((label) => ({
					label,
					type: "function",
					apply: `${label}(`,
				})),
			],
		};
	};
	return rrflowqlLanguage.data.of({ autocomplete });
};
