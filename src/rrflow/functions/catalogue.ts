/**
 * The project's function catalogue as the native layer answers it
 * (src-tauri/src/rrd/client/functions.rs).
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
	/** What it is for, in a person's words. */
	description: string | null;
	runtime: FunctionRuntimeKind;
	/** The source of a JavaScript function; a WebAssembly module has none. */
	source: string | null;
	artifact_sha256: string;
	artifact_bytes: number;
	input_shape: FunctionShape;
	output_shape: FunctionShape;
	limits: FunctionLimits;
	definition_sha256: string;
}

/** The kinds of write a function can run on, as the engine names them. */
export type WriteKind =
	| "assert_claim"
	| "put_schema"
	| "put_record"
	| "put_relation"
	| "append_event"
	| "put_vector"
	| "append_series_sample"
	| "put_geo"
	| "publish_object_reference"
	| "retire_data";

/** A function that runs on a kind of write, before that write is committed. */
export interface FunctionBinding {
	id: string;
	revision: number;
	function_id: string;
	mutation: WriteKind;
	/** The one table it is narrowed to; none is every one of that kind of write. */
	kind: string | null;
	/** The kind of event the function gives; with none it decides about the write. */
	event: string | null;
}

export interface RrdFunctions {
	/** The catalogue revision; a change must name it. */
	revision: number;
	functions: RrdFunction[];
	bindings: FunctionBinding[];
	runtimes: { runtime: FunctionRuntimeKind; profile: string; max_artifact_bytes: number }[];
	max_functions: number;
	max_input_bytes: number;
	max_output_bytes: number;
	max_description_bytes: number;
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
	/** Empty when nobody wrote one. */
	description: string;
	source: string;
	input_shape: FunctionShape;
	output_shape: FunctionShape;
	limits: FunctionLimits;
}

/** The engine's rule for an identifier: lowercase, and safe in a path. */
export const CANONICAL_ID = /^[a-z0-9][a-z0-9._-]{0,127}$/;

/** The functions a query may call: one that gives events may not be. */
export const callableFunctions = ({ functions, bindings }: RrdFunctions) => {
	const telling = new Set(bindings.flatMap((each) => (each.event ? each.function_id : [])));
	return functions.filter(({ id }) => !telling.has(id)).map(({ id }) => id);
};
