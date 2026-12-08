/*
 * Running a tab: its script, or the selected part of it, one query at a time.
 */
import type { EditorView } from "@codemirror/view";
import { readScript, type ScriptQuery, showRefusal } from "~/editor/rrflowql";
import {
	parameterNames,
	parseParameters,
	type QueryParameters,
} from "~/rrflow/client/query-parameters";
import { describeRrdError } from "~/rrflow/runtime";
import { queryRefusal, type RrdLiveEventView, type RrdSessionClient } from "~/rrflow/session";
import { MAX_HISTORY_QUERY_LENGTH } from "~/shared/config/constants";
import type { QueryTab } from "~/shared/types";
import { newId, showErrorNotification } from "~/shared/util/text/helpers";
import { useConfigStore } from "~/shell/stores/config";
import type { QueryWorkspace } from "../hooks/useQueryWorkspace";
import { type QueryRun, useQueryResults } from "../state/results";
import { programBindings } from "./program";

/**
 * The queries to run: the selection when running selections is on and one is
 * made, else the whole script. Several selections run in order; an empty one
 * stands for the query its cursor is in.
 */
export function queriesToRun(editor: EditorView, allowSelection: boolean): ScriptQuery[] {
	const { doc, selection } = editor.state;
	const whole = readScript(doc.toString());
	const ranges = allowSelection ? selection.ranges : [];
	if (ranges.length === 0 || (ranges.length === 1 && ranges[0].empty)) return whole.queries;
	return ranges.flatMap((range) => {
		if (range.empty) {
			const query = whole.queries.find((q) => q.from <= range.head && range.head <= q.to);
			return query ? [query] : [];
		}
		return readScript(doc.sliceString(range.from, range.to)).queries.map((query) => ({
			...query,
			from: query.from + range.from,
			to: query.to + range.from,
		}));
	});
}

/** Only the parameters a query names: each query of a script is its own request. */
function parametersFor(query: string, all: QueryParameters): QueryParameters {
	return Object.fromEntries(
		parameterNames(query)
			.filter((name) => name in all)
			.map((name) => [name, all[name]]),
	);
}

function refused(query: ScriptQuery, error: unknown): QueryRun["refusal"] {
	const located = queryRefusal(error);
	return {
		reason: located?.reason ?? describeRrdError(error),
		offset: located ? query.from + located.offset : null,
	};
}

/**
 * Runs a transaction program once: it commits or cancels in this one request.
 * Its `MUTATE $name` bindings come from the Variables JSON.
 */
async function runProgram(
	client: RrdSessionClient,
	query: ScriptQuery,
	variables: string,
): Promise<QueryRun> {
	const started = performance.now();
	const run = { query: query.text, from: query.from, result: null };
	const bindings = programBindings(query.text, variables);
	if (!bindings.ok) {
		return { ...run, roundTripMs: 0, refusal: { reason: bindings.error, offset: null } };
	}
	try {
		const program = await client.queryProgram(query.text, bindings.bindings);
		return { ...run, roundTripMs: performance.now() - started, program, refusal: null };
	} catch (error) {
		return { ...run, roundTripMs: performance.now() - started, refusal: refused(query, error) };
	}
}

/**
 * Runs each query once, in order; a refused one does not stop the rest. A
 * transaction program is sent whole, as one request.
 */
export async function runQueries(
	client: RrdSessionClient,
	queries: ScriptQuery[],
	parameters: QueryParameters,
	variables = "",
): Promise<QueryRun[]> {
	const runs: QueryRun[] = [];
	for (const query of queries) {
		if (query.program) {
			runs.push(await runProgram(client, query, variables));
			continue;
		}
		const started = performance.now();
		try {
			const result = await client.query(query.text, parametersFor(query.text, parameters));
			const roundTripMs = performance.now() - started;
			runs.push({ query: query.text, from: query.from, roundTripMs, result, refusal: null });
		} catch (error) {
			const roundTripMs = performance.now() - started;
			runs.push({
				query: query.text,
				from: query.from,
				roundTripMs,
				result: null,
				refusal: refused(query, error),
			});
		}
	}
	return runs;
}

/** Stops following every query a tab follows. */
export async function stopFollowing(client: RrdSessionClient | null, tab: string) {
	const { live, endLive } = useQueryResults.getState();
	for (const handle of live[tab]?.handles ?? []) {
		endLive(tab, handle);
		await client?.closeLive(handle).catch(() => undefined);
	}
}

/**
 * Follows each query: its first result is the run's result, and what it adds,
 * updates and removes afterwards arrives as messages until it is stopped.
 */
async function followQueries(
	client: RrdSessionClient,
	tab: string,
	queries: ScriptQuery[],
	parameters: QueryParameters,
): Promise<QueryRun[]> {
	const { startLive, pushLive, endLive } = useQueryResults.getState();
	const runs: QueryRun[] = [];
	const handles: string[] = [];
	startLive(tab, []);
	for (const [index, query] of queries.entries()) {
		if (query.program) {
			runs.push({
				query: query.text,
				from: query.from,
				roundTripMs: 0,
				result: null,
				refusal: {
					reason: "A transaction program runs once and cannot be followed: run it outside Live mode.",
					offset: null,
				},
			});
			continue;
		}
		const started = performance.now();
		let handle = "";
		const onEvent = (event: RrdLiveEventView) => {
			const at = Date.now();
			const base = { at, query: index + 1, handle };
			if (event.event === "rows") {
				for (const row of event.added)
					pushLive(tab, { ...base, id: newId(), action: "added", row });
				for (const change of event.updated) {
					pushLive(tab, {
						...base,
						id: newId(),
						action: "updated",
						row: change.after,
						before: change.before,
					});
				}
				for (const row of event.removed)
					pushLive(tab, { ...base, id: newId(), action: "removed", row });
			} else if (event.event === "ended") {
				pushLive(tab, { ...base, id: newId(), action: "ended", message: event.message });
				endLive(tab, handle);
			}
		};
		try {
			const live = await client.openLive(
				{
					kind: "query",
					query: query.text,
					parameters: parametersFor(query.text, parameters),
				},
				onEvent,
			);
			handle = live.handle;
			handles.push(handle);
			runs.push({
				query: query.text,
				from: query.from,
				roundTripMs: performance.now() - started,
				result: live.first,
				refusal: null,
			});
		} catch (error) {
			runs.push({
				query: query.text,
				from: query.from,
				roundTripMs: performance.now() - started,
				result: null,
				refusal: refused(query, error),
			});
		}
	}
	startLive(tab, handles);
	return runs;
}

/**
 * Runs the tab's script, or follows it in Live mode, and records what came
 * back. The engine's first refusal with a place is marked in the editor.
 */
export async function executeTab(
	workspace: QueryWorkspace,
	tab: QueryTab,
	editor: EditorView,
	allowSelection: boolean,
) {
	const { client, connection, unavailable } = workspace;
	if (!client) {
		showErrorNotification({
			title: "Nothing can run here",
			content: unavailable ?? "This window holds no session for the project's engine.",
		});
		return;
	}
	const parsed = parseParameters(tab.variables);
	if (!parsed.ok) {
		showErrorNotification({
			title: "The variables cannot be read, so nothing was run",
			content: parsed.error,
		});
		return;
	}
	const queries = queriesToRun(editor, allowSelection);
	if (queries.length === 0) return;

	const { setRuns, setRunning } = useQueryResults.getState();
	setRunning(tab.id, true);
	try {
		await stopFollowing(client, tab.id);
		const runs =
			tab.resultMode === "live"
				? await followQueries(client, tab.id, queries, parsed.parameters)
				: await runQueries(client, queries, parsed.parameters, tab.variables);
		setRuns(tab.id, runs);
		// A committed program can change the schema the editor completes from.
		if (runs.some((run) => run.program?.state === "committed")) {
			await workspace.onProgramCommitted?.();
		}

		const script = editor.state.doc.toString();
		const located = runs.find((run) => run.refusal?.offset != null)?.refusal;
		showRefusal(
			editor,
			located?.offset != null
				? { query: script, refusal: { offset: located.offset, reason: located.reason } }
				: null,
		);

		const text = queries.map((query) => query.text).join(";\n");
		if (text.length <= MAX_HISTORY_QUERY_LENGTH) {
			useConfigStore.getState().addHistoryEntry(connection, {
				id: newId(),
				query: text,
				timestamp: Date.now(),
				origin: tab.name,
			});
		}
	} finally {
		setRunning(tab.id, false);
	}
}
