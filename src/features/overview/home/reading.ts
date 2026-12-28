import type { PlanPage } from "../../../rrflow/attunement.ts";
import type { RrdQueryRowView } from "../../../rrflow/client/query-views.ts";

/**
 * What the engine has read of the project's source, in the words Home shows.
 * The engine keeps one `source-parse` record per file it has an answer for,
 * with that file's symbol and chunk counts, and one learning job per pass.
 */

export type ReadingJob = PlanPage["jobs"][number];

/** The table that holds one record per file the engine has an answer for. */
export const FILE_STATE_TABLE = "source-parse";

/** Files with an answer, and what the engine took from the ones it parsed. */
export interface ReadingTotals {
	parsed: number;
	/** Files the parser refused; only a change to the file helps. */
	refused: number;
	/** Files the parser was lost on; a later pass tries them again. */
	retry: number;
	symbols: number;
	chunks: number;
}

/** One row per file status: its files, and the symbols and chunks in them. */
export function totalsQuery(validAt: number): string {
	return `FROM record:${FILE_STATE_TABLE} AT VALID ${validAt} KNOWN HEAD PROJECT status, COUNT(*) AS files, SUM(symbols) AS symbols, SUM(chunks) AS chunks GROUP BY status`;
}

function whole(row: RrdQueryRowView, column: string): number {
	const value = row.typed[column];
	if (!value || (value.type !== "unsigned" && value.type !== "integer")) {
		throw new Error(`The engine returned no whole number for ${column}`);
	}
	const number = Number(value.value);
	if (!Number.isSafeInteger(number) || number < 0) {
		throw new Error(`The engine returned ${value.value} for ${column}`);
	}
	return number;
}

/** Adds the rows of {@link totalsQuery} up; a status this build does not know is refused. */
export function readTotals(rows: RrdQueryRowView[]): ReadingTotals {
	const totals: ReadingTotals = { parsed: 0, refused: 0, retry: 0, symbols: 0, chunks: 0 };
	for (const row of rows) {
		const status = row.typed.status;
		const files = whole(row, "files");
		if (status?.type !== "string")
			throw new Error("The engine returned a file status with no name");
		if (status.value === "parsed") {
			totals.parsed += files;
			totals.symbols += whole(row, "symbols");
			totals.chunks += whole(row, "chunks");
		} else if (status.value === "rejected") totals.refused += files;
		else if (status.value === "lost") totals.retry += files;
		else throw new Error(`The engine returned the unknown file status ${status.value}`);
	}
	return totals;
}

/** The newest pass: the highest generation, then the latest created. */
export function newestJob(jobs: ReadingJob[]): ReadingJob | null {
	let newest: ReadingJob | null = null;
	for (const job of jobs) {
		if (
			!newest ||
			BigInt(job.generation) > BigInt(newest.generation) ||
			(job.generation === newest.generation &&
				BigInt(job.created_at_unix_ms) > BigInt(newest.created_at_unix_ms))
		) {
			newest = job;
		}
	}
	return newest;
}

const STEPS: Record<string, string> = {
	connect: "Connecting to the project",
	inventory: "Listing the project's files",
	parse: "Reading the files",
};

export interface ReadingLine {
	color: "blue" | "green" | "yellow" | "red" | "gray";
	label: string;
	/** One sentence on what the engine is doing now. */
	headline: string;
	/** Whether the engine is at work, so the numbers will move. */
	working: boolean;
}

/** What the newest pass is doing, for a person who has never seen a job. */
export function describeJob(job: ReadingJob | null): ReadingLine {
	if (!job) {
		return {
			color: "gray",
			label: "Not started",
			headline: "The engine holds no reading pass for this project.",
			working: false,
		};
	}
	const step = job.next_phase
		? (STEPS[job.next_phase] ?? `Step: ${job.next_phase.replaceAll("_", " ")}`)
		: null;
	switch (job.state) {
		case "pending":
			return {
				color: "blue",
				label: "Waiting",
				headline: "A reading pass is waiting for the engine to start it.",
				working: true,
			};
		case "running":
			return {
				color: "blue",
				label: "Working",
				headline: step ? `${step}.` : "The engine is reading this project.",
				working: true,
			};
		case "succeeded":
			return {
				color: "green",
				label: "Finished",
				headline:
					"The last reading pass finished. The engine starts another when there is more to read.",
				working: false,
			};
		case "paused":
			return {
				color: "yellow",
				label: "Paused",
				headline: step ? `Paused before: ${step}.` : "The reading pass is paused.",
				working: false,
			};
		case "failed":
			return {
				color: "red",
				label: "Stopped",
				headline: step ? `Stopped with a failure at: ${step}.` : "The reading pass failed.",
				working: false,
			};
		case "cancel_requested":
		case "cancelled":
			return {
				color: "gray",
				label: "Cancelled",
				headline: "The reading pass was cancelled.",
				working: false,
			};
	}
}
