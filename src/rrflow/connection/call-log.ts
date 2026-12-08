/**
 * The calls this window makes to the engine, kept while the person asks for
 * them: which command, when, how long it took and how it ended. Arguments are
 * not kept, because they can carry a credential.
 */

/** How many calls are kept when the person has not chosen. */
export const CALL_LOG_DEFAULT_SIZE = 300;
/** The fewest and most calls the log keeps, whatever the setting says. */
export const CALL_LOG_SMALLEST = 10;
export const CALL_LOG_LARGEST = 10_000;

export interface CallRecord {
	/** Counts up from 1 in this window. */
	id: number;
	/** The native command, such as `rrd_query`. */
	command: string;
	/** When the call started, in Unix milliseconds. */
	startedAt: number;
	/** How long the engine took to answer, in milliseconds. */
	durationMs: number;
	outcome: "answered" | "failed";
	/** The failure's message, or null when the call was answered. */
	message: string | null;
	/** Whether the engine said the call may be made again later. */
	retryable: boolean;
}

export interface CallFailure {
	message: string;
	retryable: boolean;
}

/** One command's calls, summed. */
export interface CallSummary {
	command: string;
	calls: number;
	failed: number;
	slowestMs: number;
	medianMs: number;
}

const bound = (size: number) =>
	Number.isFinite(size)
		? Math.min(CALL_LOG_LARGEST, Math.max(CALL_LOG_SMALLEST, Math.floor(size)))
		: CALL_LOG_DEFAULT_SIZE;

export class CallLog {
	private enabled = false;
	private size = CALL_LOG_DEFAULT_SIZE;
	private next = 1;
	/** Newest first; replaced, never changed, so readers can compare it. */
	private kept: readonly CallRecord[] = [];
	private readonly listeners = new Set<() => void>();

	/** Turns recording on or off and sets how many calls are kept. */
	configure(enabled: boolean, size: number): void {
		this.enabled = enabled;
		this.size = bound(size);
		if (this.kept.length > this.size) this.replace(this.kept.slice(0, this.size));
	}

	get recording(): boolean {
		return this.enabled;
	}

	get capacity(): number {
		return this.size;
	}

	/** Keeps one finished call, when recording is on. */
	record(command: string, startedAt: number, durationMs: number, failure: CallFailure | null) {
		if (!this.enabled) return;
		const call: CallRecord = {
			id: this.next++,
			command,
			startedAt,
			durationMs: Math.max(0, Math.round(durationMs * 10) / 10),
			outcome: failure ? "failed" : "answered",
			message: failure?.message ?? null,
			retryable: failure?.retryable ?? false,
		};
		this.replace([call, ...this.kept].slice(0, this.size));
	}

	/** The kept calls, newest first. */
	entries(): readonly CallRecord[] {
		return this.kept;
	}

	clear(): void {
		this.replace([]);
	}

	subscribe(listener: () => void): () => void {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	}

	private replace(next: readonly CallRecord[]) {
		this.kept = next;
		for (const listener of this.listeners) listener();
	}
}

/** Each command's calls in `calls`, the busiest first. */
export function summarizeCalls(calls: readonly CallRecord[]): CallSummary[] {
	const byCommand = new Map<string, CallRecord[]>();
	for (const call of calls) {
		const list = byCommand.get(call.command) ?? [];
		list.push(call);
		byCommand.set(call.command, list);
	}
	return [...byCommand]
		.map(([command, list]) => {
			const times = list.map((call) => call.durationMs).sort((a, b) => a - b);
			return {
				command,
				calls: list.length,
				failed: list.filter((call) => call.outcome === "failed").length,
				slowestMs: times[times.length - 1],
				medianMs: times[Math.floor((times.length - 1) / 2)],
			};
		})
		.sort((a, b) => b.calls - a.calls || a.command.localeCompare(b.command));
}

/** The kept calls as the JSON file the person can save. */
export function callLogFile(calls: readonly CallRecord[], savedAt: number): string {
	return `${JSON.stringify(
		{
			saved_at: new Date(savedAt).toISOString(),
			summary: summarizeCalls(calls),
			calls: [...calls].reverse(),
		},
		null,
		"\t",
	)}\n`;
}

/** The one log every native call in this window is recorded in. */
export const callLog = new CallLog();
