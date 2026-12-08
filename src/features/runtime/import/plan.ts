/*
 * Turns a CSV, JSON or NDJSON file into the engine's typed writes: one
 * `put_record` per row into a record table, or one `put_relation` per row into
 * a relation table, cut into changes the engine accepts. Each change is
 * previewed and committed on its own, so one refused change never hides the
 * rest. Rows this side can already tell the engine would refuse (no id, an id
 * that is not canonical, a value that does not fit its declared type) are
 * reported here and never sent. Pure, so `scripts/test-import-plan.mjs` checks
 * it without a window.
 */
import Papa from "papaparse";
import { MAX_CHANGE_MUTATIONS, putRecord, putRelation } from "../../../rrflow/client/mutations.ts";
import { toQueryValue } from "../../../rrflow/client/query-parameters.ts";
import {
	type DataReference,
	isCanonicalId,
	parseValue,
	type QueryValue,
	type QueryValueType,
	type TransactionMutation,
} from "../../../rrflow/model.ts";

/** Rows per change: well under the engine's limit, so a refusal costs little to retry. */
export const DEFAULT_BATCH = 256;

export type ImportFormat = "csv" | "json" | "ndjson";

/** One source row: a CSV row is all text, a JSON row keeps its JSON values. */
export type SourceRow = Record<string, unknown>;

export interface ParsedFile {
	rows: SourceRow[];
	/** Every column any row has, in first-seen order. */
	columns: string[];
	/** Why lines or the file could not be read. */
	errors: string[];
}

export function formatOf(fileName: string): ImportFormat {
	const lower = fileName.toLowerCase();
	if (lower.endsWith(".ndjson") || lower.endsWith(".jsonl")) return "ndjson";
	if (lower.endsWith(".json")) return "json";
	return "csv";
}

/** How a CSV file is read. */
export interface CsvOptions {
	/** The first line names the columns; without it columns are `column_1`, `column_2`, ... */
	headers: boolean;
	/** One character between cells; empty detects it from the file. */
	delimiter: string;
}

export const DEFAULT_CSV: CsvOptions = { headers: true, delimiter: "" };

function parseCsv(text: string, options: CsvOptions, errors: string[]): SourceRow[] {
	const delimiter = options.delimiter === "\\t" ? "\t" : options.delimiter;
	if (options.headers) {
		const result = Papa.parse<Record<string, string>>(text, {
			header: true,
			delimiter,
			skipEmptyLines: true,
		});
		for (const error of result.errors) {
			errors.push(`Line ${(error.row ?? 0) + 2}: ${error.message}`);
		}
		return result.data;
	}
	const result = Papa.parse<string[]>(text, { header: false, delimiter, skipEmptyLines: true });
	for (const error of result.errors) {
		errors.push(`Line ${(error.row ?? 0) + 1}: ${error.message}`);
	}
	return result.data.map((cells) =>
		Object.fromEntries(cells.map((cell, index) => [`column_${index + 1}`, cell])),
	);
}

export function parseFile(
	text: string,
	format: ImportFormat,
	csv: CsvOptions = DEFAULT_CSV,
): ParsedFile {
	const errors: string[] = [];
	let rows: SourceRow[] = [];
	if (format === "csv") {
		rows = parseCsv(text, csv, errors);
	} else if (format === "json") {
		try {
			const parsed: unknown = JSON.parse(text);
			// One object is one row; an array holds a row per object.
			const items = Array.isArray(parsed) ? parsed : [parsed];
			rows = items.filter((row, index) => keep(row, index + 1, errors));
		} catch (cause) {
			errors.push(`Not valid JSON: ${(cause as Error).message}`);
		}
	} else {
		text.split(/\r?\n/).forEach((line, index) => {
			if (!line.trim()) return;
			try {
				const row: unknown = JSON.parse(line);
				if (keep(row, index + 1, errors)) rows.push(row as SourceRow);
			} catch (cause) {
				errors.push(`Line ${index + 1}: not valid JSON (${(cause as Error).message})`);
			}
		});
	}
	const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))];
	return { rows, columns, errors };
}

function keep(row: unknown, line: number, errors: string[]): row is SourceRow {
	if (row !== null && typeof row === "object" && !Array.isArray(row)) return true;
	errors.push(`Row ${line}: not a JSON object`);
	return false;
}

/** Where a row's identity and ends come from. */
export interface ImportMapping {
	/** The table written to. */
	kind: string;
	family: "record" | "relation";
	/** Column holding each row's id. */
	idColumn: string;
	/** For a relation: the kind and column of each end. */
	from?: { kind: string; column: string };
	to?: { kind: string; column: string };
	/** Columns written as properties, with the type each takes. A column left out is not written. */
	properties: Record<string, QueryValueType>;
	/** The property each column is written as; a column not named here keeps its own name. */
	names?: Record<string, string>;
	/** Valid time every written version holds from, in Unix milliseconds. */
	validFrom: number;
	/** Empty cells are left out of a row rather than written as an empty string. */
	skipEmpty: boolean;
}

export interface RowRefusal {
	/** One-based position in the file's rows. */
	row: number;
	reason: string;
}

export interface ImportPlan {
	/** Changes to preview and commit in order; each holds the rows it writes. */
	changes: { rows: number[]; mutations: TransactionMutation[] }[];
	refused: RowRefusal[];
}

/** The value a cell takes for a property of type `type`. */
export function cellValue(cell: unknown, type: QueryValueType): QueryValue {
	if (typeof cell !== "string") {
		const item = toQueryValue(cell);
		if (item.type === type) return item;
		// JSON numbers read as unsigned or integer; let the declared type decide.
		if (typeof cell === "number" || typeof cell === "boolean") {
			return parseValue(type, String(cell));
		}
		throw new Error(`a ${item.type} does not fit a ${type} property`);
	}
	if (type === "list" || type === "map") {
		let parsed: unknown;
		try {
			parsed = JSON.parse(cell);
		} catch {
			throw new Error(`a ${type} cell must hold JSON`);
		}
		return cellValue(parsed, type);
	}
	return parseValue(type, cell.trim());
}

function endOf(row: SourceRow, end: { kind: string; column: string } | undefined, name: string) {
	if (!end) throw new Error(`no ${name} end is mapped`);
	const id = String(row[end.column] ?? "").trim();
	if (!isCanonicalId(id)) throw new Error(`${name} id "${id}" is not a canonical id`);
	return { kind: end.kind, id } satisfies DataReference;
}

/** The property `column` is written as. */
export function propertyName(mapping: Pick<ImportMapping, "names">, column: string): string {
	return mapping.names?.[column]?.trim() || column;
}

/** Why no row of the mapping can be written: two columns written as one property. */
export function mappingProblems(mapping: Pick<ImportMapping, "names" | "properties">): string[] {
	const owners = new Map<string, string[]>();
	for (const column of Object.keys(mapping.properties)) {
		const name = propertyName(mapping, column);
		owners.set(name, [...(owners.get(name) ?? []), column]);
	}
	return [...owners]
		.filter(([, columns]) => columns.length > 1)
		.map(([name, columns]) => `Columns ${columns.join(", ")} are all written as "${name}".`);
}

export function planImport(
	rows: SourceRow[],
	mapping: ImportMapping,
	batch = DEFAULT_BATCH,
): ImportPlan {
	const size = Math.max(1, Math.min(batch, MAX_CHANGE_MUTATIONS));
	const refused: RowRefusal[] = [];
	const written: { row: number; mutation: TransactionMutation }[] = [];
	const seen = new Map<string, number>();
	rows.forEach((row, index) => {
		const position = index + 1;
		try {
			const id = String(row[mapping.idColumn] ?? "").trim();
			if (!isCanonicalId(id)) {
				throw new Error(
					id
						? `id "${id}" is not a canonical id (lowercase letters, digits, '.', '-', '_')`
						: `no id in column "${mapping.idColumn}"`,
				);
			}
			const earlier = seen.get(id);
			if (earlier !== undefined) throw new Error(`id "${id}" repeats row ${earlier}`);
			const properties: Record<string, QueryValue> = {};
			for (const [column, type] of Object.entries(mapping.properties)) {
				const cell = row[column];
				if (cell === undefined || (mapping.skipEmpty && cell === "")) continue;
				try {
					properties[propertyName(mapping, column)] = cellValue(cell, type);
				} catch (cause) {
					throw new Error(`"${column}": ${(cause as Error).message}`);
				}
			}
			const target = { kind: mapping.kind, id };
			const mutation =
				mapping.family === "relation"
					? putRelation(
							target,
							endOf(row, mapping.from, "from"),
							endOf(row, mapping.to, "to"),
							properties,
							mapping.validFrom,
						)
					: putRecord(target, properties, mapping.validFrom);
			seen.set(id, position);
			written.push({ row: position, mutation });
		} catch (cause) {
			refused.push({ row: position, reason: (cause as Error).message });
		}
	});
	const changes: ImportPlan["changes"] = [];
	for (let start = 0; start < written.length; start += size) {
		const slice = written.slice(start, start + size);
		changes.push({
			rows: slice.map((entry) => entry.row),
			mutations: slice.map((entry) => entry.mutation),
		});
	}
	return { changes, refused };
}

/** Property types from the schema, or from the first row's JSON when undeclared. */
export function suggestTypes(
	columns: string[],
	declared: Record<string, { value_type: string }>,
	first: SourceRow | undefined,
): Record<string, QueryValueType> {
	const types: Record<string, QueryValueType> = {};
	for (const column of columns) {
		const known = declared[column]?.value_type;
		if (known) {
			types[column] = known as QueryValueType;
			continue;
		}
		const cell = first?.[column];
		types[column] =
			typeof cell === "string" || cell === undefined ? "string" : toQueryValue(cell).type;
	}
	return types;
}
