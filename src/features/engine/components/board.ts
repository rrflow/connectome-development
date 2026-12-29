import type { MetricSnapshot } from "../../../rrflow/metrics.ts";
import type { RrdCollectionView, RrdVectorArtifactView } from "../../../rrflow/session.ts";
import type { Activity, EngineReading } from "./model.ts";

/*
 * The engine as its parts, each said in words a person who builds with it
 * reads: what the part is for, whether it is set up, and what it did since the
 * last look. Every statement comes from a number the engine reported. A part
 * with no reading says so, a part with nothing to work on says why, and a part
 * the engine does not have is shown as not built.
 */

export type BoardState = "working" | "ready" | "idle" | "off" | "missing" | "unknown";

/** Where a card opens: the view that shows this part in full. */
export type BoardLink =
	| "measurements"
	| "storage"
	| "lsm"
	| "cld"
	| "query"
	| "records"
	| "vectors"
	| "schema";

export interface BoardPart {
	id: string;
	/** What it does, as its title: `Vector search`. */
	title: string;
	/** The engine's own name for it: `HNSW`. */
	part: string;
	/** One sentence on what it is for. */
	what: string;
	state: BoardState;
	/** What the numbers say now. */
	now: string;
	/** Why it is idle, off or missing, and what would change that. */
	why?: string;
	link?: BoardLink;
}

export const STATE_LABEL: Record<BoardState, string> = {
	working: "Working now",
	ready: "Ready",
	idle: "Nothing to work on yet",
	off: "Switched off",
	missing: "Not built yet",
	unknown: "No reading",
};

export interface BoardInput {
	reading: EngineReading;
	activity: Activity | null;
	indexes: readonly { kind: string; state: string; artifact_rows: number | null }[];
	/** Null while not yet read or when this session may not read them. */
	collections: readonly RrdCollectionView[] | null;
	artifacts: readonly RrdVectorArtifactView[];
	/** Null when this session may not read the engine's measurements. */
	metrics: MetricSnapshot | null;
	records: number | null;
	relations: number | null;
	/** How long the last test query took to come back, in milliseconds. */
	queryMs: number | null;
}

const count = (value: number, one: string, many = `${one}s`) =>
	`${value.toLocaleString()} ${value === 1 ? one : many}`;

function size(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
	if (bytes < 1024 ** 3) return `${(bytes / 1024 / 1024).toFixed(1)} MiB`;
	return `${(bytes / 1024 ** 3).toFixed(2)} GiB`;
}

function span(micros: number): string {
	if (micros < 1_000) return `${Math.round(micros)} µs`;
	if (micros < 1_000_000) return `${Math.round(micros / 1_000)} ms`;
	return `${(micros / 1_000_000).toFixed(1)} s`;
}

const lately = (activity: Activity | null) =>
	activity ? ` in the last ${Math.round(activity.seconds)} seconds` : "";

function transactions(input: BoardInput): BoardPart {
	const base = {
		id: "transactions",
		title: "Transactions",
		part: "rrflowTX",
		what: "Lets one write happen at a time, so two writers can never half-overwrite each other.",
		link: "measurements" as const,
	};
	const metrics = input.metrics;
	if (!metrics)
		return {
			...base,
			state: "unknown",
			now: "This session may not read the engine's measurements.",
		};
	const slot = metrics.writer_slot;
	if (slot.waiting > 0 || slot.held) {
		const waiting =
			slot.waiting > 0
				? `${count(slot.waiting, "write")} waiting for a turn`
				: "none waiting";
		return { ...base, state: "working", now: `A write is in progress; ${waiting}.` };
	}
	if (slot.admitted === 0)
		return {
			...base,
			state: "ready",
			now: "No write has been made since the engine started.",
		};
	return {
		...base,
		state: "ready",
		now: `${count(slot.admitted, "write")} since the engine started; the longest wait for a turn was ${span(slot.wait.max_micros)}.`,
	};
}

function log(input: BoardInput): BoardPart {
	const { kv } = input.reading;
	const base = {
		id: "log",
		title: "Write-ahead log",
		part: "WAL",
		what: "Every write is put on disk here first, so nothing is lost if the engine stops mid-write.",
		link: "storage" as const,
	};
	if (kv.walBytes === null || kv.physicalSequence === null)
		return { ...base, state: "unknown", now: "The engine reported no log reading." };
	const written = input.activity?.physicalMutations ?? 0;
	return {
		...base,
		state: written > 0 ? "working" : "ready",
		now:
			written > 0
				? `${count(written, "entry", "entries")} written${lately(input.activity)}; ${size(kv.walBytes)} kept.`
				: `${count(kv.physicalSequence, "entry", "entries")} written so far; ${size(kv.walBytes)} kept.`,
	};
}

function hot(input: BoardInput): BoardPart {
	const { kv } = input.reading;
	const base = {
		id: "hot",
		title: "Hot store",
		part: "rrflowLSM",
		what: "Holds recent data in memory and sorted files on disk, tuned for fast writes and reads.",
		link: "lsm" as const,
	};
	if (kv.segments === null && kv.memtableKeys === null)
		return { ...base, state: "unknown", now: "The engine reported no store reading." };
	const moved = (input.activity?.flushes ?? 0) + (input.activity?.compactions ?? 0);
	const holds = `${count(kv.memtableKeys ?? 0, "key")} in memory, ${count(kv.segments ?? 0, "file")} on disk${kv.segmentBytes === null ? "" : ` (${size(kv.segmentBytes)})`}`;
	return {
		...base,
		state: moved > 0 ? "working" : "ready",
		now:
			moved > 0
				? `Moved memory to disk or merged files ${count(moved, "time")}${lately(input.activity)}. ${holds}.`
				: `${holds}.`,
	};
}

function cold(input: BoardInput): BoardPart {
	const cld = input.reading.cld;
	const base = {
		id: "cold",
		title: "Cold store",
		part: "rrflowCLD",
		what: "Keeps older history in compact column files, so the hot store stays small.",
		link: "cld" as const,
	};
	if (!cld) return { ...base, state: "unknown", now: "The engine reported no cold store." };
	if (!cld.enabled)
		return {
			...base,
			state: "off",
			now: "Off for this installation.",
			why: "Cold storage is chosen when a project is installed. This one was installed without it.",
		};
	if (cld.stopped) return { ...base, state: "idle", now: "Stopped.", why: cld.stopped };
	const advanced = input.activity?.cldCursorAdvance ?? 0;
	return {
		...base,
		state: advanced > 0 || cld.pending ? "working" : "ready",
		now: `${count(cld.files, "file")} written, covering changes up to ${cld.through_cursor.toLocaleString()}.`,
	};
}

function records(input: BoardInput): BoardPart {
	const base = {
		id: "records",
		title: "Records and relations",
		part: "rrflowDB",
		what: "The data itself: records, the links between them, and every earlier version of each.",
		link: "records" as const,
	};
	const changed = input.activity?.changes ?? 0;
	const holds =
		input.records === null
			? `Change ${input.reading.head.toLocaleString()} is the latest`
			: `${count(input.records, "record")} and ${count(input.relations ?? 0, "relation")}`;
	return {
		...base,
		state: changed > 0 ? "working" : "ready",
		now:
			changed > 0
				? `${count(changed, "change")} committed${lately(input.activity)}. ${holds}.`
				: `${holds}.`,
	};
}

function queries(input: BoardInput): BoardPart {
	const base = {
		id: "queries",
		title: "Queries",
		part: "rrflowQL",
		what: "Answers questions about the data, using an index when one fits.",
		link: "query" as const,
	};
	const indexes = input.indexes.filter((index) => index.kind !== "bm25").length;
	if (input.queryMs === null)
		return { ...base, state: "unknown", now: "No test query has come back yet." };
	return {
		...base,
		state: "ready",
		now: `A test query came back in ${Math.round(input.queryMs)} ms. ${count(indexes, "index", "indexes")} set up.`,
	};
}

function text(input: BoardInput): BoardPart {
	const base = {
		id: "text",
		title: "Text search",
		part: "BM25",
		what: "Finds records by the words in them, ranking the best matches first.",
		link: "schema" as const,
	};
	const indexes = input.indexes.filter((index) => index.kind === "bm25");
	if (indexes.length === 0)
		return {
			...base,
			state: "idle",
			now: "No text index is set up.",
			why: "A text index is added to a table's text field. When a project's source is read, the engine adds one for the text it stores.",
		};
	const rows = indexes.reduce((sum, index) => sum + (index.artifact_rows ?? 0), 0);
	const building = indexes.filter((index) => index.state !== "ready").length;
	return {
		...base,
		state: building > 0 ? "working" : "ready",
		now: `${count(indexes.length, "text index", "text indexes")} over ${count(rows, "entry", "entries")}${building > 0 ? `; ${building} still building` : ""}.`,
	};
}

function vectors(input: BoardInput): BoardPart[] {
	const search = {
		id: "vectors",
		title: "Vector search",
		part: "HNSW",
		what: "Finds records by meaning: the nearest neighbours of a vector, without scanning them all.",
		link: "vectors" as const,
	};
	const compact = {
		id: "compact",
		title: "Compact vectors",
		part: "TurboQuant",
		what: "Shrinks vectors to a few bits each so far more fit in memory, then re-checks the best at full precision.",
		link: "vectors" as const,
	};
	const noVectors =
		"The engine stores and searches vectors it is given; it does not make them. None have been given to this project. An embedding endpoint supplies them.";
	if (input.collections === null)
		return [
			{ ...search, state: "unknown", now: "The vector collections have not been read." },
			{ ...compact, state: "unknown", now: "The vector collections have not been read." },
		];
	const named = input.collections.reduce((sum, entry) => sum + entry.vectors.length, 0);
	if (named === 0)
		return [
			{ ...search, state: "idle", now: "No vectors in this project.", why: noVectors },
			{ ...compact, state: "idle", now: "No vectors to make compact.", why: noVectors },
		];
	const graphs = input.artifacts.filter((entry) => /hnsw/i.test(entry.kind));
	const codes = input.artifacts.filter((entry) => /turbo/i.test(entry.kind));
	const bytes = (entries: readonly RrdVectorArtifactView[]) =>
		entries.reduce((sum, entry) => sum + entry.object_length, 0);
	const collections = `${count(input.collections.length, "collection")}, ${count(named, "kind", "kinds")} of vector`;
	return [
		graphs.length > 0
			? {
					...search,
					state: "ready",
					now: `${collections}. ${count(graphs.length, "search graph")} built (${size(bytes(graphs))}).`,
				}
			: {
					...search,
					state: "idle",
					now: `${collections}, searched by comparing every vector.`,
					why: "No search graph has been built for these vectors. Building one is offered under Vectors.",
				},
		codes.length > 0
			? {
					...compact,
					state: "ready",
					now: `${count(codes.length, "compact copy", "compact copies")} published (${size(bytes(codes))}).`,
				}
			: {
					...compact,
					state: "idle",
					now: "No compact copy has been made.",
					why: "Compact copies are built from the vectors on request, under Vectors.",
				},
	];
}

const metricTree: BoardPart = {
	id: "metric-tree",
	title: "Metric tree",
	part: "M-tree",
	what: "An index for nearest-neighbour search under any distance, exact rather than approximate.",
	state: "missing",
	now: "The engine has no M-tree.",
	why: "It has not been written. Vector search today is exact comparison or HNSW.",
};

/** The engine's parts, in the order a write passes through them and then a read. */
export function boardParts(input: BoardInput): BoardPart[] {
	return [
		transactions(input),
		log(input),
		hot(input),
		cold(input),
		records(input),
		queries(input),
		text(input),
		...vectors(input),
		metricTree,
	];
}

/** One sentence over the whole board. */
export function boardSummary(parts: readonly BoardPart[]): string {
	const tally = (state: BoardState) => parts.filter((part) => part.state === state).length;
	const said = [
		[tally("working"), "working now"],
		[tally("ready"), "ready"],
		[tally("idle"), "with nothing to work on yet"],
		[tally("off"), "switched off"],
		[tally("missing"), "not built yet"],
		[tally("unknown"), "with no reading"],
	] as const;
	return `${parts.length} parts: ${said
		.filter(([number]) => number > 0)
		.map(([number, words]) => `${number} ${words}`)
		.join(", ")}.`;
}
