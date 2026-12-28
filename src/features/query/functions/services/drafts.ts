/**
 * What the Functions view decides about text, with no engine in it: names,
 * searching, and reading what a person typed. It imports only types and the
 * engine's rule for a name, so it is tested on its own.
 */
import {
	CANONICAL_ID,
	type FunctionDraft,
	type FunctionLimits,
	type FunctionRuntimeKind,
	type FunctionShape,
	type RrdFunction,
} from "../../../../rrflow/functions/catalogue.ts";

/** Why `id` cannot name a function, or nothing when it can. */
export function functionIdError(id: string, taken: readonly string[]): string | undefined {
	if (!id) {
		return undefined;
	}
	if (!CANONICAL_ID.test(id)) {
		return "Lowercase letters and digits, then '.', '-' or '_': for example double-score";
	}
	return taken.includes(id) ? "A function already has this name" : undefined;
}

/** The functions whose name holds every word typed, in name order. */
export function matchingFunctions<T extends { id: string }>(
	functions: readonly T[],
	search: string,
): T[] {
	const words = search.toLowerCase().split(/\s+/).filter(Boolean);
	return functions
		.filter((entry) => words.every((word) => entry.id.includes(word)))
		.sort((a, b) => a.id.localeCompare(b.id));
}

/** A name for a copy of `id` that no function has: `id-copy`, `id-copy-2`, … */
export function copyName(id: string, taken: readonly string[]): string {
	const base = `${id}-copy`;
	if (!taken.includes(base)) {
		return base;
	}
	for (let count = 2; ; count++) {
		const name = `${base}-${count}`;
		if (!taken.includes(name)) {
			return name;
		}
	}
}

/** A shape as the text a person edits. */
export const shapeText = (shape: FunctionShape) => JSON.stringify(shape, null, 2);

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

/** The shape a person typed, or why it is not one. The engine checks the rest. */
export function parseShape(text: string): Parsed<FunctionShape> {
	const parsed = parseJson(text);
	if (!parsed.ok) {
		return parsed;
	}
	const value = parsed.value;
	if (typeof value !== "object" || value === null || Array.isArray(value)) {
		return { ok: false, error: 'A shape is an object such as {"shape": "boolean"}' };
	}
	if (typeof (value as FunctionShape).shape !== "string") {
		return { ok: false, error: 'A shape names its kind in "shape"' };
	}
	return { ok: true, value: value as FunctionShape };
}

/** JSON a person typed, or why it cannot be read. */
export function parseJson(text: string): Parsed<unknown> {
	try {
		return { ok: true, value: JSON.parse(text) };
	} catch (error) {
		return { ok: false, error: error instanceof Error ? error.message : String(error) };
	}
}

/** A new function's draft: it answers its input, and takes and gives any value. */
export function newDraft(id: string, limits: FunctionLimits): FunctionDraft {
	return {
		id,
		description: "",
		source: "(input) => input",
		input_shape: { shape: "canonical_value_v1" },
		output_shape: { shape: "canonical_value_v1" },
		limits,
	};
}

/** The draft that reproduces a stored function, under `id`. */
export function draftOf(entry: RrdFunction, id = entry.id): FunctionDraft {
	return {
		id,
		description: entry.description ?? "",
		source: entry.source ?? "",
		input_shape: entry.input_shape,
		output_shape: entry.output_shape,
		limits: entry.limits,
	};
}

/** Whether a draft differs from the function it was opened from. */
export function draftChanged(draft: FunctionDraft, stored: RrdFunction | undefined): boolean {
	return !stored || JSON.stringify(draft) !== JSON.stringify(draftOf(stored));
}

/**
 * Whether the shape text being typed differs from what is stored: text that
 * cannot be read is a change a person can revert, and text that reads as the
 * stored shape is not one, however it is spaced.
 */
export function shapeTextChanged(text: string, stored: FunctionShape | undefined): boolean {
	const parsed = parseShape(text);
	return !parsed.ok || !stored || JSON.stringify(parsed.value) !== JSON.stringify(stored);
}

/** The file a person downloads for one function: everything needed to write it again. */
export function definitionFile(entry: RrdFunction): { name: string; text: string } {
	return {
		name: `${entry.id}.function.json`,
		text: `${JSON.stringify(
			{
				id: entry.id,
				revision: entry.revision,
				description: entry.description ?? undefined,
				runtime: entry.runtime,
				source: entry.source,
				input_shape: entry.input_shape,
				output_shape: entry.output_shape,
				limits: entry.limits,
				definition_sha256: entry.definition_sha256,
				artifact_sha256: entry.artifact_sha256,
			},
			null,
			2,
		)}\n`,
	};
}

export const RUNTIME_LABEL: Record<FunctionRuntimeKind, string> = {
	java_script_es2020: "JavaScript",
	web_assembly_v1: "WebAssembly",
};
