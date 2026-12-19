/**
 * What a function that runs on writes is, in words and rules, with no screen
 * and no engine in it. It imports only its neighbour, so it is tested alone.
 */
import { CANONICAL_ID, type FunctionBinding, type WriteKind } from "./catalogue.ts";

interface Write {
	write: WriteKind;
	/** What happens, after "when". */
	label: string;
	/** Whether the table is one this write goes to; without it the write names no table. */
	takes?: (model: string) => boolean;
}

const among =
	(...models: string[]) =>
	(model: string) =>
		models.includes(model);

/** The kinds of write, in the order a person is likely to want them. */
export const WRITES: readonly Write[] = [
	{
		write: "put_record",
		label: "a record is written",
		takes: among(
			"document",
			"relational",
			"graph_node",
			"key_value",
			"reasoning_record",
			"lifecycle_record",
		),
	},
	{ write: "put_relation", label: "a relation is written", takes: among("graph_relation") },
	{
		write: "append_event",
		label: "an event is written",
		takes: among("event", "reasoning_event", "lifecycle_event"),
	},
	{ write: "put_vector", label: "a vector is written", takes: among("vector") },
	{ write: "append_series_sample", label: "a sample is written", takes: among("time_series") },
	{ write: "put_geo", label: "a place is written", takes: among("geo") },
	{
		write: "publish_object_reference",
		label: "an object is published",
		takes: among("object"),
	},
	{ write: "retire_data", label: "anything is ended or removed" },
	{ write: "assert_claim", label: "a claim is made" },
	{ write: "put_schema", label: "the schema is changed" },
];

const writeOf = (kind: WriteKind) => WRITES.find(({ write }) => write === kind);

/** The write that fills a table of this model. */
export const writeInto = (model: string): WriteKind | undefined =>
	WRITES.find(({ takes }) => takes?.(model))?.write;

/** The tables a write can be narrowed to, or none when it names no table. */
export const tablesOf = (
	kind: WriteKind,
	tables: readonly { name: string; model: string }[],
): string[] | undefined => {
	const takes = writeOf(kind)?.takes;
	return takes && tables.filter(({ model }) => takes(model)).map(({ name }) => name);
};

/** When it runs: "When a record is written to note". */
export function whenText({ mutation, kind }: Pick<FunctionBinding, "mutation" | "kind">): string {
	const label = writeOf(mutation)?.label ?? mutation;
	return kind ? `When ${label} to ${kind}` : `When ${label}`;
}

/** What its answer does. */
export const doesText = (event: string | null) =>
	event
		? `its answer is written with it, as an event in ${event}`
		: "it decides whether that may happen";

/** Whether a function bound so runs when a table of this model and name is written to. */
export const runsOn = (
	binding: Pick<FunctionBinding, "mutation" | "kind">,
	table: { name: string; model: string },
) =>
	binding.mutation === writeInto(table.model) &&
	(binding.kind === null || binding.kind === table.name);

/** A free name for a new one: `guard-on-note`, `guard-on-note-2`, … */
export function bindingName(
	functionId: string,
	{ mutation, kind }: Pick<FunctionBinding, "mutation" | "kind">,
	taken: readonly string[],
): string {
	const on = (kind ?? mutation).toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
	const base = `${functionId}-on-${on}`.slice(0, 120);
	for (let count = 1; ; count++) {
		const name = count === 1 ? base : `${base}-${count}`;
		if (!taken.includes(name)) return name;
	}
}

/** Why this cannot be saved, or nothing. The engine checks the rest. */
export function bindingProblem(
	{ id, function_id }: Pick<FunctionBinding, "id" | "function_id">,
	tells: boolean,
	event: string | null,
	taken: readonly string[],
): string | undefined {
	if (!function_id) return "Choose the function to run.";
	if (tells && !event) return "Choose the table its events are written to.";
	if (!CANONICAL_ID.test(id)) {
		return "Its name is lowercase letters and digits, then '.', '-' or '_'.";
	}
	return taken.includes(id) ? "Something else that runs on writes has this name." : undefined;
}
