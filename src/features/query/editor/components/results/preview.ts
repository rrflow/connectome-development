import { plainRow } from "~/rrflow/client/query-values";
import type { QueryTab } from "~/shell/config/model/queries";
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

/** "committed, 2 mutations" for a transaction program. */
export function programDescription(run: QueryRun): string | null {
	const program = run.program;
	if (!program) return null;
	const count = program.commit?.mutation_count ?? program.mutation_count;
	return `${program.state}, ${count} ${count === 1 ? "mutation" : "mutations"}`;
}

/** What to say where rows would be: the refusal, or what a program did. */
export function runNote(run: QueryRun): string {
	const program = programDescription(run);
	if (program) return `This transaction program ${program}; a program returns no rows.`;
	return run.refusal?.reason ?? "";
}

/** A run's rows as JSON text, what a program did, or the engine's refusal. */
export function runJson(run: QueryRun): string {
	if (run.program) {
		const { state, mutation_count, canonical_program, transaction_id, commit } = run.program;
		return JSON.stringify(
			{ state, mutation_count, transaction_id, commit: commit ?? null, canonical_program },
			null,
			"\t",
		);
	}
	if (!run.result) return JSON.stringify(`The engine refused this query: ${run.refusal?.reason}`);
	return JSON.stringify(run.result.rows.map(plainRow), null, "\t");
}

/** "4 rows in 12.3 ms", or why it was refused. */
export function runDescription(run: QueryRun): string {
	const program = programDescription(run);
	if (program) return `${program} in ${run.roundTripMs.toFixed(1)} ms`;
	if (!run.result) return "refused by the engine";
	const rows = rowCount(run);
	return `${rows} ${rows === 1 ? "row" : "rows"} in ${run.roundTripMs.toFixed(1)} ms`;
}
