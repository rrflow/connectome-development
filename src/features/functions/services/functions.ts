/**
 * The project's functions, read and changed through the native layer.
 *
 * The engine keeps every function in one catalogue that is replaced whole, one
 * revision at a time. The native layer (`rrd_functions` and its siblings) does
 * the digests and builds the catalogue with the engine contract's own types.
 */
import { call } from "~/rrflow/session";
import type { FunctionDraft, RrdFunctionRun, RrdFunctions } from "./drafts.ts";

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
