/*
 * The typed writes a transaction program's `MUTATE $name` statements stand
 * for, read from the tab's Variables.
 *
 * A program writes a record or a relation as text with `PUT` and `RETIRE`,
 * which need nothing from here. Every other write goes through a binding:
 * `MUTATE $row` names a mutation, and the mutation itself is JSON in the
 * contract's form, such as `{ "mutation": "put_record", "reference": { "kind":
 * "note", "id": "n1" }, "valid_from": 1796690922422, "properties": { … } }`.
 * Its shape is
 * the engine's to check when the program runs. This module imports nothing
 * from the app, so Node runs it as written.
 */

import type { TransactionMutation } from "../../../../rrflow/model.ts";

const MUTATE = /\bMUTATE\s+\$([A-Za-z0-9_.]+)/gi;
/** A string as the engine reads one: to the next `"` no backslash precedes. */
const STRING = /"(?:[^"\\]|\\.)*"?/gs;

/**
 * The binding names a program's `MUTATE` statements use, each once, in order.
 * A string is a value a `PUT` writes: words inside one name nothing.
 */
export function mutationNames(program: string): string[] {
	const statements = program.replace(STRING, '""');
	return [...new Set([...statements.matchAll(MUTATE)].map((match) => match[1]))];
}

export type ProgramBindings =
	| { ok: true; bindings: Record<string, TransactionMutation> }
	| { ok: false; error: string };

/**
 * Each binding the program names, taken from the Variables JSON under its
 * name, with or without the `$`. A name with no value, or with a value that
 * is not an object, is refused here, before anything is sent.
 */
export function programBindings(program: string, variables: string): ProgramBindings {
	const names = mutationNames(program);
	if (names.length === 0) return { ok: true, bindings: {} };
	let parsed: unknown = {};
	if (variables.trim()) {
		try {
			parsed = JSON.parse(variables);
		} catch (cause) {
			return {
				ok: false,
				error: `Variables are not valid JSON: ${(cause as Error).message}`,
			};
		}
	}
	const given = (typeof parsed === "object" && parsed !== null ? parsed : {}) as Record<
		string,
		unknown
	>;
	const bindings: Record<string, TransactionMutation> = {};
	for (const name of names) {
		const value = given[name] ?? given[`$${name}`];
		if (typeof value !== "object" || value === null || Array.isArray(value)) {
			return {
				ok: false,
				error: `MUTATE $${name} has no mutation in Variables: give "${name}" a JSON object such as { "mutation": "put_record", … }.`,
			};
		}
		bindings[name] = value as TransactionMutation;
	}
	return { ok: true, bindings };
}
