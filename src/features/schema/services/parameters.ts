/*
 * Stored parameters: the rules of the Parameters view, with no engine call.
 *
 * A parameter is a named value the engine keeps with the schema. A query reads
 * it as `$name` when the request sends no value of that name. It is written by
 * a schema statement, `PARAM name VALUE value [DESCRIPTION "text"]`, and
 * removed by `DROP PARAM name`, each inside a transaction program. The value is
 * typed here as the statement writes it, and the engine is the one that reads
 * it: this module checks only what would break the statement apart.
 *
 * This module imports nothing, so Node runs it as written.
 */

/** One stored parameter, as `FROM schema:parameter` returns it. */
export interface StoredParameter {
	name: string;
	/** The engine's name for the value's type: `string`, `list`, `map`, … */
	valueType: string;
	/** The value as a PARAM statement writes it. */
	valueText: string;
	description: string;
}

/** What the editor holds: a parameter being written or changed. */
export interface ParameterDraft {
	name: string;
	valueText: string;
	description: string;
}

/** The query that lists every stored parameter at the newest schema. */
export const PARAMETERS_QUERY =
	"FROM schema:parameter AT VALID 0 KNOWN HEAD PROJECT parameter, value_type, value_text, description ORDER BY parameter";

/** One row of a query answer: each value as the engine typed it, whole. */
export interface ParameterRow {
	typed: Record<string, { type: string; value?: unknown } | undefined>;
}

/** A typed string value's text; nothing for null or a value of another type. */
const text = (value: { type: string; value?: unknown } | undefined): string =>
	value?.type === "string" && typeof value.value === "string" ? value.value : "";

/**
 * The parameters in the rows of `PARAMETERS_QUERY`. The typed values are read,
 * not the display text beside them, which is cut short and spells null out.
 */
export function parametersOf(rows: ParameterRow[]): StoredParameter[] {
	return rows.map((row) => ({
		name: text(row.typed.parameter),
		valueType: text(row.typed.value_type),
		valueText: text(row.typed.value_text),
		description: text(row.typed.description),
	}));
}

/** The engine's rule for a name: letters, digits and `_`, at most 64. */
const NAME = /^[A-Za-z0-9_]{1,64}$/;

/** Why `name` cannot name a new parameter, or nothing. */
export function parameterNameError(name: string, taken: readonly string[]): string | undefined {
	if (name === "") return undefined;
	if (!NAME.test(name)) {
		return "Use letters, digits and _ only, at most 64. A query reads it as $name.";
	}
	if (taken.includes(name)) return "A parameter already has that name.";
	return undefined;
}

/** A name for a copy of `name` that no parameter has. */
export function copyName(name: string, taken: readonly string[]): string {
	const base = `${name.slice(0, 58)}_copy`;
	if (!taken.includes(base)) return base;
	for (let count = 2; ; count++) {
		const next = `${base}${count}`;
		if (!taken.includes(next)) return next;
	}
}

/** A string as rrflowQL writes one: in double quotes, `\` and `"` escaped. */
export function quoted(value: string): string {
	return `"${value.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;
}

/**
 * Why the value as typed cannot go into a statement, or nothing. Only what
 * would end the statement early or leave it open is checked here; whether it
 * is a value at all is the engine's to say.
 */
export function valueTextProblem(valueText: string): string | undefined {
	const value = valueText.trim();
	if (value === "") return "Type a value.";
	let inString = false;
	for (let index = 0; index < value.length; index++) {
		const character = value[index];
		if (inString) {
			if (character === "\\") index++;
			else if (character === '"') inString = false;
		} else if (character === '"') {
			inString = true;
		} else if (character === ";") {
			return 'A ; ends a statement. Put it inside "double quotes" to keep it in a string.';
		}
	}
	if (inString) return 'A string is opened with " and never closed.';
	return undefined;
}

/** The schema statement that writes `draft`. */
export function parameterStatement(draft: ParameterDraft): string {
	const description = draft.description.trim();
	return `PARAM ${draft.name} VALUE ${draft.valueText.trim()}${
		description ? ` DESCRIPTION ${quoted(description)}` : ""
	}`;
}

/** The schema statement that removes the parameter `name`. */
export const dropStatement = (name: string) => `DROP PARAM ${name}`;

/**
 * One statement as a transaction program. `commit` false asks the engine to
 * read and check the statement and write nothing.
 */
export const program = (statement: string, commit: boolean) =>
	`BEGIN; ${statement}; ${commit ? "COMMIT" : "CANCEL"};`;

/** The draft that edits a stored parameter. */
export const draftOf = (stored: StoredParameter): ParameterDraft => ({
	name: stored.name,
	valueText: stored.valueText,
	description: stored.description,
});

/** Whether `draft` differs from what the engine holds for it. */
export function draftChanged(draft: ParameterDraft, stored: StoredParameter | undefined): boolean {
	if (!stored) return true;
	return (
		draft.valueText.trim() !== stored.valueText ||
		draft.description.trim() !== stored.description
	);
}

/** The parameters whose name or description holds `search`, in any case. */
export function matchingParameters(
	parameters: StoredParameter[],
	search: string,
): StoredParameter[] {
	const wanted = search.trim().toLowerCase();
	if (!wanted) return parameters;
	return parameters.filter(
		(parameter) =>
			parameter.name.toLowerCase().includes(wanted) ||
			parameter.description.toLowerCase().includes(wanted),
	);
}

/** A few values as a PARAM statement writes them, shown beside the editor. */
export const VALUE_EXAMPLES = [
	['"text in double quotes"', "a string"],
	["42, -7, 0.25", "a whole number, a negative one, a decimal"],
	["true, false, null", ""],
	['("north", "south")', "a list"],
	['MAP ("low" 1, "high" 10)', "a map with quoted keys"],
] as const;
