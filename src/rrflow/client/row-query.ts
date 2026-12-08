import type { RrdQueryView } from "./query-views.ts";

/**
 * The rrflowQL source that reads the rows of each table model, and the reads
 * the Explorer runs for a table: how many rows its filter admits, and one page
 * of them in an order. The engine parses, authorizes, budgets, filters, orders,
 * pages and counts every one of them.
 */
const ROW_SOURCES: Record<string, string> = {
	document: "record",
	relational: "record",
	graph_node: "record",
	key_value: "record",
	graph_relation: "relation",
	event: "event",
	lifecycle_event: "event",
	reasoning_event: "event",
	reasoning_record: "record",
	lifecycle_record: "record",
	geo: "geo",
};

/** Sources the schema must register on a table before its rows can be read. */
const REGISTERED_SOURCES = new Set(["record", "relation", "event"]);

/** A name the query grammar accepts unquoted. */
const QUERYABLE_NAME = /^[A-Za-z_][A-Za-z0-9_-]*$/;

/**
 * The engine fields each source gives every row whose values it can order:
 * one bool, integer, unsigned, string or digest type each.
 */
const ORDERED_BUILTINS: Record<string, string[]> = {
	record: ["id", "valid_from", "valid_to"],
	relation: ["id", "from_kind", "from_id", "to_kind", "to_id", "valid_from", "valid_to"],
	event: ["cursor", "at", "actor", "subject_kind", "subject_id"],
	geo: ["id", "subject_kind", "subject_id", "field", "valid_from", "valid_to", "geometry_kind"],
};

/** Columns the table shows joined from several engine fields, ordered by those fields. */
const JOINED_COLUMNS: Record<string, string[]> = {
	from: ["from_kind", "from_id"],
	to: ["to_kind", "to_id"],
	subject: ["subject_kind", "subject_id"],
};

/** Value types the engine orders. A decimal is text to it, so it is not one of them. */
const ORDERED_TYPES = new Set(["bool", "integer", "unsigned", "string", "digest"]);

/** One read point: a count and every page of it read the same rows. */
export interface ReadPoint {
	validAt: number;
	/** The engine cursor the read sees; `HEAD` is the newest committed state. */
	knownAt: number | "HEAD";
}

export interface RowPage {
	/** Engine fields to order by, then by identity; none keeps identity order. */
	order: { fields: string[]; descending: boolean } | null;
	limit: number;
	offset: number;
}

export function rowSource(model: string): string | undefined {
	return ROW_SOURCES[model];
}

/** Whether the schema must name `source` on a table for its rows to be readable. */
export function needsRegistration(source: string): boolean {
	return REGISTERED_SOURCES.has(source);
}

export function isQueryableName(name: string): boolean {
	return QUERYABLE_NAME.test(name);
}

/**
 * The engine fields that order the Explorer by `column`, or null when the
 * engine cannot order it. `declared` maps each declared property to its value
 * type; a property the schema does not declare has no type to order by. The
 * `id` column of an event is its cursor.
 */
export function orderFields(
	column: string,
	source: string,
	declared: Record<string, string>,
): string[] | null {
	const builtins = ORDERED_BUILTINS[source] ?? [];
	if (column === "id" && source === "event") return ["cursor"];
	const joined = JOINED_COLUMNS[column];
	if (joined) return joined.every((field) => builtins.includes(field)) ? joined : null;
	if (builtins.includes(column)) return [column];
	return ORDERED_TYPES.has(declared[column] ?? "") ? [column] : null;
}

const where = (filter: string) => (filter.trim() ? ` WHERE ${filter.trim()}` : "");

/** How many of a table's rows a `filter`, written as rrflowQL's WHERE condition, admits. */
export function tableCountQuery(
	source: string,
	table: string,
	filter: string,
	at: ReadPoint,
): string {
	return `FROM ${source}:${table} AT VALID ${at.validAt} KNOWN ${at.knownAt}${where(filter)} PROJECT COUNT(*)`;
}

/**
 * One page of the rows a `filter` admits, in the engine's order. Missing
 * values sort last in either direction, as the Explorer has always shown them.
 */
export function tablePageQuery(
	source: string,
	table: string,
	filter: string,
	page: RowPage,
	at: ReadPoint,
): string {
	const direction = page.order?.descending ? "DESC NULLS LAST" : "ASC";
	const order = page.order?.fields.length
		? ` ORDER BY ${page.order.fields.map((field) => `${field} ${direction}`).join(", ")}`
		: "";
	return `FROM ${source}:${table} AT VALID ${at.validAt} KNOWN ${at.knownAt}${where(filter)} PROJECT *${order} LIMIT ${page.limit} OFFSET ${page.offset}`;
}

/** A table's current rows, up to `limit`, as a query to open and edit. */
export function tableRowsQuery(
	source: string,
	table: string,
	filter: string,
	limit: number,
	now = Date.now(),
): string {
	return `FROM ${source}:${table} AT VALID ${now} KNOWN HEAD${where(filter)} PROJECT * LIMIT ${limit}`;
}

/**
 * Most rows one read holds when a whole table is read (export, database file,
 * Clear table): the reads go in pages of this many rows at one read point.
 */
export const READ_LIMIT = 1000;

/** The total a COUNT(*) read returned, or undefined when it holds none. */
export function readCount(view: RrdQueryView): number | undefined {
	const value = view.rows[0]?.typed.count;
	if (!value || (value.type !== "unsigned" && value.type !== "integer")) return undefined;
	const count = Number(value.value);
	return Number.isSafeInteger(count) ? count : undefined;
}
