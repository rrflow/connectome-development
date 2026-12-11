/**
 * What the Functions view decides about text, with no engine in it: the shapes
 * of what the native layer answers, names, searching, and reading what a
 * person typed. It imports nothing, so it is tested on its own.
 */
export type FunctionRuntimeKind = "java_script_es2020" | "web_assembly_v1";

/** The engine's typed shape of a function's input or output. */
export type FunctionShape = { shape: string; [field: string]: unknown };

export interface FunctionLimits {
	max_input_bytes: number;
	max_output_bytes: number;
	memory_bytes: number;
	stack_bytes: number;
	max_interrupts: number;
	max_fuel: number;
}

export interface RrdFunction {
	id: string;
	revision: number;
	runtime: FunctionRuntimeKind;
	/** The source of a JavaScript function; a WebAssembly module has none. */
	source: string | null;
	artifact_sha256: string;
	artifact_bytes: number;
	input_shape: FunctionShape;
	output_shape: FunctionShape;
	limits: FunctionLimits;
	definition_sha256: string;
	/** Transaction bindings that pin this function, so it cannot change here. */
	bound_by: string[];
}

export interface RrdFunctions {
	/** The catalogue revision; a change must name it. */
	revision: number;
	functions: RrdFunction[];
	runtimes: { runtime: FunctionRuntimeKind; profile: string; max_artifact_bytes: number }[];
	max_functions: number;
	max_input_bytes: number;
	max_output_bytes: number;
	new_function_limits: FunctionLimits;
}

export interface RrdFunctionRun {
	function_id: string;
	output: unknown;
	invocation_id: string;
	catalogue_revision: number;
	fuel_consumed: number;
	interrupts_consumed: number;
	receipt_sha256: string;
}

export interface FunctionDraft {
	id: string;
	source: string;
	input_shape: FunctionShape;
	output_shape: FunctionShape;
	limits: FunctionLimits;
}

/** The engine's rule for an identifier: lowercase, and safe in a path. */
const FUNCTION_ID = /^[a-z0-9][a-z0-9._-]{0,127}$/;

/** Why `id` cannot name a function, or nothing when it can. */
export function functionIdError(id: string, taken: readonly string[]): string | undefined {
	if (!id) {
		return undefined;
	}
	if (!FUNCTION_ID.test(id)) {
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
