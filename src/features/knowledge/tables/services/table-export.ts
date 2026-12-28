/*
 * A whole table written to a file the Import rows tab reads back: one object
 * per current row holding its id, a relation's two end ids, and every other
 * property as the engine typed it. Valid times are not written: an import
 * writes the rows again from the time it runs, so the engram's history stays
 * where it is. Pure, so `scripts/test-explorer.mjs` checks it without a
 * window.
 */
import Papa from "papaparse";
import { BUILT_IN_FIELDS, type WriteFamily } from "../../../../rrflow/client/mutations.ts";
import { type PlainValue, plainValue } from "../../../../rrflow/client/query-values.ts";
import type { RrdQueryRowView } from "../../../../rrflow/client/query-views.ts";

export type ExportFormat = "ndjson" | "json" | "csv";

export const EXPORT_FORMATS: { format: ExportFormat; label: string; extension: string }[] = [
	{ format: "ndjson", label: "NDJSON", extension: "ndjson" },
	{ format: "json", label: "JSON", extension: "json" },
	{ format: "csv", label: "CSV", extension: "csv" },
];

/** The columns an exported row starts with, in the order the import maps them. */
const LEADING: Record<WriteFamily, readonly string[]> = {
	record: ["id"],
	relation: ["id", "from_id", "to_id"],
};

/** One row as the import reads it: its id (and a relation's end ids) first, then its properties. */
export function exportRow(row: RrdQueryRowView, family: WriteFamily): Record<string, PlainValue> {
	const out: Record<string, PlainValue> = {};
	for (const name of LEADING[family]) {
		const value = row.typed[name];
		out[name] = value ? plainValue(value) : null;
	}
	const skip = new Set(BUILT_IN_FIELDS[family]);
	for (const [name, value] of Object.entries(row.typed)) {
		if (!skip.has(name)) out[name] = plainValue(value);
	}
	return out;
}

/** A cell as CSV holds it: nested values as their JSON, null as empty. */
const cell = (value: PlainValue) =>
	value === null ? "" : typeof value === "object" ? JSON.stringify(value) : value;

/** The rows as the file's text. */
export function exportText(rows: Record<string, PlainValue>[], format: ExportFormat): string {
	if (format === "ndjson") return rows.map((row) => `${JSON.stringify(row)}\n`).join("");
	if (format === "json") return `${JSON.stringify(rows, null, 2)}\n`;
	const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))];
	return Papa.unparse({
		fields: columns,
		data: rows.map((row) => columns.map((column) => cell(row[column] ?? null))),
	});
}
