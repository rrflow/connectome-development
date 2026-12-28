/**
 * Sends an import plan to the engine one change at a time. Each change is
 * previewed, then committed exactly as previewed, so a change the engine
 * refuses writes nothing. A refused change of several rows is sent again one
 * row at a time, so the rows the engine accepts still land and each refusal
 * names its own row.
 */
import type { TransactionMutation } from "../../../rrflow/model.ts";
import type { ImportPlan } from "./plan.ts";

/** The part of the native session an import needs. */
export interface ChangeSender<Preview> {
	previewChange(mutations: TransactionMutation[]): Promise<Preview>;
	commitChange(preview: Preview): Promise<{ last_runtime_cursor: number | null }>;
	discardChange(preview: Preview): Promise<void>;
	describe(failure: unknown): string;
}

export interface ImportOutcome {
	committedRows: number;
	committedChanges: number;
	lastCursor: number | null;
	/** Rows the engine refused, each with the engine's reason. */
	refused: { row: number; reason: string }[];
}

/** Commits `mutations`, or answers why the engine refused them. */
async function send<Preview>(
	sender: ChangeSender<Preview>,
	mutations: TransactionMutation[],
): Promise<{ cursor: number | null } | { reason: string }> {
	let preview: Preview | undefined;
	try {
		preview = await sender.previewChange(mutations);
		const receipt = await sender.commitChange(preview);
		preview = undefined;
		return { cursor: receipt.last_runtime_cursor };
	} catch (failure) {
		if (preview !== undefined) await sender.discardChange(preview).catch(() => undefined);
		return { reason: sender.describe(failure) };
	}
}

/** Runs every change of `plan` in order. `progress` is told after each change. */
export async function runImport<Preview>(
	plan: ImportPlan,
	sender: ChangeSender<Preview>,
	progress: (done: number, total: number) => void = () => undefined,
): Promise<ImportOutcome> {
	const outcome: ImportOutcome = {
		committedRows: 0,
		committedChanges: 0,
		lastCursor: null,
		refused: [],
	};
	const commit = (rows: number, cursor: number | null) => {
		outcome.committedRows += rows;
		outcome.committedChanges += 1;
		outcome.lastCursor = cursor ?? outcome.lastCursor;
	};
	for (const [index, change] of plan.changes.entries()) {
		const result = await send(sender, change.mutations);
		if ("cursor" in result) {
			commit(change.rows.length, result.cursor);
		} else if (change.rows.length === 1) {
			outcome.refused.push({ row: change.rows[0], reason: result.reason });
		} else {
			// A plan writes one mutation per row, in row order.
			for (const [position, row] of change.rows.entries()) {
				const single = await send(sender, [change.mutations[position]]);
				if ("cursor" in single) commit(1, single.cursor);
				else outcome.refused.push({ row, reason: single.reason });
			}
		}
		progress(index + 1, plan.changes.length);
	}
	return outcome;
}
