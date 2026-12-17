/**
 * The project's functions, read and changed through the native layer.
 *
 * The engine keeps every function in one catalogue that is replaced whole, one
 * revision at a time. The native layer (`rrd_functions` and its siblings) does
 * the digests and builds the catalogue with the engine contract's own types.
 */
import { call } from "~/rrflow/session";
import type { FunctionBinding, FunctionDraft, RrdFunctionRun, RrdFunctions } from "./catalogue";

/** One cached read of the catalogue per session, whoever shows it. */
export const functionsQueryKey = (sessionKey: string) => ["rrd-functions", sessionKey] as const;

export const readFunctions = (profile: string) => call<RrdFunctions>("rrd_functions", { profile });

export const saveFunction = (profile: string, expected_revision: number, draft: FunctionDraft) =>
	call<RrdFunctions>("rrd_function_save", {
		profile,
		request: { expected_revision, ...draft },
	});

export const removeFunction = (profile: string, expected_revision: number, id: string) =>
	call<RrdFunctions>("rrd_function_remove", { profile, request: { expected_revision, id } });

export const runFunction = (profile: string, id: string, input: unknown) =>
	call<RrdFunctionRun>("rrd_function_run", { profile, request: { id, input } });

/** Runs a function on a kind of write from now on, or changes how it does. */
export const bindFunction = (
	profile: string,
	expected_revision: number,
	binding: Omit<FunctionBinding, "revision">,
) =>
	call<RrdFunctions>("rrd_function_bind", {
		profile,
		request: { expected_revision, ...binding },
	});

export const unbindFunction = (profile: string, expected_revision: number, id: string) =>
	call<RrdFunctions>("rrd_function_unbind", { profile, request: { expected_revision, id } });
