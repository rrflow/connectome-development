import { plainRow } from "~/rrflow/client/query-values";
import type { QueryTab } from "~/shared/types";
import type { QueryRun } from "../../state/results";

export interface PreviewProps {
	runs: QueryRun[];
	/** Which run the single-result modes show. */
	selected: number;
	tab: QueryTab;
	isLive: boolean;
}

/** How many rows a run returned; a refused run returned none. */
export const rowCount = (run: QueryRun) => run.result?.returned_rows ?? 0;

/** A run's rows as JSON text, or the engine's refusal. */
export function runJson(run: QueryRun): string {
	if (!run.result) return JSON.stringify(`The engine refused this query: ${run.refusal?.reason}`);
	return JSON.stringify(run.result.rows.map(plainRow), null, "\t");
}

/** "4 rows in 12.3 ms", or why it was refused. */
export function runDescription(run: QueryRun): string {
	if (!run.result) return "refused by the engine";
	const rows = rowCount(run);
	return `${rows} ${rows === 1 ? "row" : "rows"} in ${run.roundTripMs.toFixed(1)} ms`;
}
