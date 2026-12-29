import type { DurationHistogram, MetricSnapshot } from "../../../rrflow/metrics.ts";

/** A length of time as a person reads it: `180 µs`, `12 ms`, `1.4 s`, `2 min 5 s`. */
export function spanText(micros: number): string {
	if (micros < 1_000) return `${Math.round(micros)} µs`;
	const ms = micros / 1_000;
	if (ms < 10) return `${ms.toFixed(1)} ms`;
	if (ms < 1_000) return `${Math.round(ms)} ms`;
	const seconds = ms / 1_000;
	if (seconds < 60) return `${seconds < 10 ? seconds.toFixed(1) : Math.round(seconds)} s`;
	const whole = Math.round(seconds);
	return `${Math.floor(whole / 60)} min ${whole % 60} s`;
}

/** How many durations a histogram holds. */
export const observed = (histogram: DurationHistogram) =>
	histogram.counts.reduce((sum, count) => sum + count, 0);

/**
 * The duration half of the requests were at or under: the upper bound of the
 * bucket holding the middle one. The engine keeps buckets, not each value, so
 * this is "up to", and the longest value stands in for the last, open bucket.
 */
export function typical(histogram: DurationHistogram): number | null {
	const total = observed(histogram);
	if (total === 0) return null;
	let seen = 0;
	for (const [index, count] of histogram.counts.entries()) {
		seen += count;
		if (seen * 2 >= total)
			return Math.min(
				histogram.bounds_micros[index] ?? histogram.max_micros,
				histogram.max_micros,
			);
	}
	return histogram.max_micros;
}

/** An operation's catalogue name as a person reads it: `Memory save`. */
export function operationName(operation: string): string {
	const words = operation.replaceAll("-", " ");
	return words.charAt(0).toUpperCase() + words.slice(1);
}

export interface OperationRow {
	operation: string;
	name: string;
	answered: number;
	refused: number;
	inFlight: number;
	typicalMicros: number | null;
	longestMicros: number;
	totalMicros: number;
	/** This operation's part of all the time the engine spent answering, 0 to 1. */
	share: number;
}

/** One row for each operation, the one that took the most time in all first. */
export function operationRows(snapshot: Pick<MetricSnapshot, "operations">): OperationRow[] {
	const all = snapshot.operations.reduce((sum, entry) => sum + entry.duration.sum_micros, 0);
	return snapshot.operations
		.map((entry) => ({
			operation: entry.operation,
			name: operationName(entry.operation),
			answered: entry.succeeded + entry.refused,
			refused: entry.refused,
			inFlight: entry.in_flight,
			typicalMicros: typical(entry.duration),
			longestMicros: entry.duration.max_micros,
			totalMicros: entry.duration.sum_micros,
			share: all === 0 ? 0 : entry.duration.sum_micros / all,
		}))
		.sort((a, b) => b.totalMicros - a.totalMicros || a.operation.localeCompare(b.operation));
}

/** What the engine calls a kind of work that takes the writer, in words a person reads. */
const WORK: Record<string, string> = {
	AttunementCommand: "Starting or steering the reading of the project",
	AttunementReplanPreview: "Planning the reading of the project again",
	InventoryPublish: "Storing the list of the project's files",
	ParsePrepare: "Preparing the tables for parsed files",
	ParseCommit: "Storing a batch of parsed files",
	SaveMemory: "Saving a memory",
	CloseMemory: "Closing a memory",
};

/** A kind of work in words: a known one by its sentence, any other by its name spaced out. */
export function workName(work: string): string {
	const several = work.startsWith("[") && work.endsWith("]");
	const bare = several ? work.slice(1, -1) : work;
	const known = WORK[bare];
	const words =
		known ??
		bare
			.replace(/([a-z0-9])([A-Z])/g, "$1 $2")
			.replace(/^./, (first) => first.toUpperCase())
			.replace(/ ([A-Z])(?=[a-z])/g, (_, letter: string) => ` ${letter.toLowerCase()}`);
	return several ? `${words} (several at once)` : words;
}

export interface HolderRow {
	work: string;
	name: string;
	times: number;
	typicalMicros: number | null;
	longestMicros: number;
	totalMicros: number;
	/** This work's part of all the time the writer was held, 0 to 1. */
	share: number;
}

/** One row for each kind of work that held the writer, the one that held it longest in all first. */
export function holderRows(snapshot: Pick<MetricSnapshot, "writer_slot">): HolderRow[] {
	const holders = snapshot.writer_slot.holders;
	const all = holders.reduce((sum, entry) => sum + entry.held.sum_micros, 0);
	return holders
		.map((entry) => ({
			work: entry.work,
			name: workName(entry.work),
			times: observed(entry.held),
			typicalMicros: typical(entry.held),
			longestMicros: entry.held.max_micros,
			totalMicros: entry.held.sum_micros,
			share: all === 0 ? 0 : entry.held.sum_micros / all,
		}))
		.sort((a, b) => b.totalMicros - a.totalMicros || a.work.localeCompare(b.work));
}

export interface Totals {
	answered: number;
	refused: number;
	inFlight: number;
}

export function totals(rows: OperationRow[]): Totals {
	return rows.reduce(
		(sum, row) => ({
			answered: sum.answered + row.answered,
			refused: sum.refused + row.refused,
			inFlight: sum.inFlight + row.inFlight,
		}),
		{ answered: 0, refused: 0, inFlight: 0 },
	);
}

/** A request this long is called slow, in microseconds: one second. */
export const SLOW = 1_000_000;

/** What a person should look at first, each as one sentence. Empty when nothing stands out. */
export function standsOut(snapshot: MetricSnapshot): string[] {
	const found: string[] = [];
	const rows = operationRows(snapshot);
	const slot = snapshot.writer_slot;
	if (slot.waiting > 0)
		found.push(
			`${slot.waiting} ${slot.waiting === 1 ? "write is" : "writes are"} waiting right now for the engine's one writer.`,
		);
	if (slot.refused > 0)
		found.push(
			`${slot.refused} ${slot.refused === 1 ? "write was" : "writes were"} turned away before getting the writer; the longest had waited ${spanText(slot.refused_wait.max_micros)}.`,
		);
	if (slot.wait.max_micros >= SLOW)
		found.push(
			`A write waited ${spanText(slot.wait.max_micros)} for the writer before it could start.`,
		);
	for (const holder of [...holderRows(snapshot)]
		.sort((a, b) => b.longestMicros - a.longestMicros)
		.slice(0, 2))
		if (holder.longestMicros >= SLOW)
			found.push(
				`${holder.name} kept the writer for ${spanText(holder.longestMicros)} at the longest; nothing else could be written meanwhile.`,
			);
	const first = rows[0];
	// A share of very little time is not a finding.
	if (first && first.share >= 0.5 && rows.length > 1 && first.totalMicros >= SLOW)
		found.push(
			`${first.name} took ${Math.round(first.share * 100)}% of all the time the engine spent answering.`,
		);
	for (const row of [...rows].sort((a, b) => b.longestMicros - a.longestMicros).slice(0, 3))
		if (row.longestMicros >= SLOW)
			found.push(`The slowest ${row.name} took ${spanText(row.longestMicros)}.`);
	for (const row of rows)
		if (row.refused > 0 && row.refused * 2 >= row.answered)
			found.push(`${row.refused} of ${row.answered} ${row.name} requests were refused.`);
	return found;
}

/** The measurements as text to paste into a note or a message. */
export function measurementText(snapshot: MetricSnapshot): string {
	const rows = operationRows(snapshot);
	const sum = totals(rows);
	const slot = snapshot.writer_slot;
	const lines = [
		`RRFlow engine measurements, ${new Date(snapshot.observed_at_unix_ms).toISOString()}`,
		`Measured since ${new Date(snapshot.measured_since_unix_ms).toISOString()} (${snapshot.instance_id})`,
		"",
		`Requests answered: ${sum.answered} (${sum.refused} refused), ${sum.inFlight} in flight`,
		`Writes: ${slot.admitted} given the writer, ${slot.refused} turned away, ${slot.waiting} waiting now; longest wait ${spanText(slot.wait.max_micros)}`,
	];
	const { resident_bytes: memory, cpu_time_ms: processor } = snapshot.process;
	if (typeof memory === "number") lines.push(`Memory: ${Math.round(memory / 1_048_576)} MiB`);
	if (typeof processor === "number")
		lines.push(`Processor time used: ${spanText(processor * 1_000)}`);
	const notes = standsOut(snapshot);
	if (notes.length) lines.push("", "What stands out:", ...notes.map((note) => `- ${note}`));
	lines.push("", "Operation | Requests | Refused | Typical (up to) | Slowest | Time in all");
	for (const row of rows)
		lines.push(
			[
				row.name,
				row.answered,
				row.refused,
				row.typicalMicros === null ? "none yet" : spanText(row.typicalMicros),
				spanText(row.longestMicros),
				spanText(row.totalMicros),
			].join(" | "),
		);
	const holders = holderRows(snapshot);
	if (holders.length) {
		lines.push("", "What kept the writer | Times | Usually up to | Longest | Time in all");
		for (const holder of holders)
			lines.push(
				[
					holder.name,
					holder.times,
					holder.typicalMicros === null ? "none yet" : spanText(holder.typicalMicros),
					spanText(holder.longestMicros),
					spanText(holder.totalMicros),
				].join(" | "),
			);
	}
	return `${lines.join("\n")}\n`;
}

/** The file a person saves: the engine's answer whole, with what stood out and when it was saved. */
export function measurementFile(snapshot: MetricSnapshot, savedAtUnixMs: number): string {
	return `${JSON.stringify(
		{
			format: "connectome-engine-measurements-v1",
			saved_at_unix_ms: savedAtUnixMs,
			stands_out: standsOut(snapshot),
			measurements: snapshot,
		},
		null,
		"\t",
	)}\n`;
}

/** A name for the saved file that sorts by when it was saved. */
export function measurementFileName(savedAtUnixMs: number): string {
	const stamp = new Date(savedAtUnixMs).toISOString().slice(0, 19).replaceAll(":", "");
	return `engine-measurements-${stamp}.json`;
}
