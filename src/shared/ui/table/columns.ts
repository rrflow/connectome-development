/*
 * Which columns a row table shows, in what order, and how a column sorts.
 * Besides the engine's own columns, a table can show four drawn from several
 * of them: `id` as the row's `kind:id` link, `from` and `to` for a relation's
 * ends, `subject` for what an event or a location belongs to, and `location`
 * for a geo row's point or box.
 */
import { type PlainValue, plainValue } from "../../../rrflow/client/query-values.ts";
import type { RrdQueryRowView } from "../../../rrflow/client/query-views.ts";

/** The column rows are ordered by, and which way. */
export type ColumnSort = [column: string, direction: "asc" | "desc"];

/** Columns the engine gives as parts, shown joined. */
const PARTS: Record<string, string[]> = {
	from: ["from_kind", "from_id"],
	to: ["to_kind", "to_id"],
	subject: ["subject_kind", "subject_id"],
	location: [
		"geometry_kind",
		"longitude",
		"latitude",
		"southwest_longitude",
		"southwest_latitude",
		"northeast_longitude",
		"northeast_latitude",
	],
};

/** Columns every row of a table repeats, which the table's name already says. */
const REPEATED = new Set(["kind"]);
/** Times the engine keeps for every version, shown last. */
export const TIME_COLUMNS = ["valid_from", "valid_to"];

/**
 * The columns a table of rows shows: `id` first, then the joined ends and
 * subject, then the rest alphabetically, then the valid times. `valid_to`
 * shows only when a row has one.
 */
export function tableColumns(engine: string[], rows: RrdQueryRowView[]): string[] {
	const present = new Set(engine);
	const joined = Object.entries(PARTS)
		.filter(([, parts]) => parts.some((part) => present.has(part)))
		.map(([name]) => name);
	const hidden = new Set([
		"id",
		...REPEATED,
		...TIME_COLUMNS,
		...joined.flatMap((name) => PARTS[name]),
	]);
	const rest = engine.filter((column) => !hidden.has(column)).sort((a, b) => a.localeCompare(b));
	const times = TIME_COLUMNS.filter(
		(column) =>
			present.has(column) &&
			(column !== "valid_to" || rows.some((row) => row.typed[column]?.type === "unsigned")),
	);
	return ["id", ...joined, ...rest, ...times];
}

/**
 * A query's own columns, as it projected them, with a `location` column added
 * before them when they hold a geo row's point or box, so the place opens on
 * the map as it does in the Explorer.
 */
export function withLocation(columns: string[]): string[] {
	const present = new Set(columns);
	const point = present.has("longitude") && present.has("latitude");
	const box = [
		"southwest_longitude",
		"southwest_latitude",
		"northeast_longitude",
		"northeast_latitude",
	].every((part) => present.has(part));
	if ((!point && !box) || present.has("location")) return columns;
	const first = columns.findIndex((column) => PARTS.location.includes(column));
	return [...columns.slice(0, first), "location", ...columns.slice(first)];
}

/** A row's value in a column, as sorting and copying read it. */
export function cellValue(row: RrdQueryRowView, column: string): PlainValue | undefined {
	if (column === "identity") return row.identity;
	const parts = PARTS[column];
	if (parts) {
		const text = parts.map((part) => row.values[part] ?? "").join(":");
		return text.replace(/:+$/, "") || undefined;
	}
	if (column === "id" && row.typed.id === undefined) return row.identity;
	const value = row.typed[column];
	return value === undefined ? undefined : plainValue(value);
}

function compare(a: PlainValue, b: PlainValue): number {
	if (typeof a === "number" && typeof b === "number") return a - b;
	return String(typeof a === "object" ? JSON.stringify(a) : a).localeCompare(
		String(typeof b === "object" ? JSON.stringify(b) : b),
		undefined,
		{ numeric: true },
	);
}

/** Rows ordered by one column; missing values last either way. */
export function sortRows(
	rows: RrdQueryRowView[],
	column: string,
	descending: boolean,
): RrdQueryRowView[] {
	const missing: RrdQueryRowView[] = [];
	const held: { row: RrdQueryRowView; key: PlainValue }[] = [];
	for (const row of rows) {
		const key = cellValue(row, column);
		if (key === undefined || key === null) missing.push(row);
		else held.push({ row, key });
	}
	held.sort((a, b) => (descending ? compare(b.key, a.key) : compare(a.key, b.key)));
	return [...held.map(({ row }) => row), ...missing];
}
