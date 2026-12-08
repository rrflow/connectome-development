/**
 * The rrflowQL source that reads the rows of each table model, and the read
 * the Explorer runs for a table. The engine still parses, authorizes and
 * budgets every query.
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

/**
 * Most rows one read holds. rrflowQL has no COUNT, so the Explorer pages and
 * counts within this read and says so when the table holds more. A sort on a
 * column the engine can order is part of the read (ORDER BY), so the rows read
 * are the first in that order; any other sort orders the rows read.
 */
export const READ_LIMIT = 1000;

/** A name the query grammar accepts unquoted. */
const QUERYABLE_NAME = /^[A-Za-z_][A-Za-z0-9_-]*$/;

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
 * A table's current rows, at the newest committed state, narrowed by a
 * `filter` written as rrflowQL's WHERE condition.
 */
export function tableRowsQuery(
	source: string,
	table: string,
	filter = "",
	limit = READ_LIMIT,
	now = Date.now(),
	order?: RowOrder,
): string {
	const where = filter.trim() ? ` WHERE ${filter.trim()}` : "";
	const by = order ? ` ORDER BY ${order.field}${order.descending ? " DESC" : ""}` : "";
	return `FROM ${source}:${table} AT VALID ${now} KNOWN HEAD${where} PROJECT *${by} LIMIT ${limit}`;
}

/** A column the engine orders the read by. */
export interface RowOrder {
	field: string;
	descending: boolean;
}

/**
 * Whether the engine can order `source` rows by `column`: a built-in field or
 * a declared property. The engine refuses to order by a property the schema
 * does not declare, so those sorts stay on the rows read.
 */
export function engineOrders(
	column: string,
	builtIn: readonly string[],
	declared: Record<string, unknown>,
): boolean {
	return isQueryableName(column) && (builtIn.includes(column) || column in declared);
}
