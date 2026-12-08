/*
 * A whole database in one file: the schema as one rrflowQL transaction
 * program of `TABLE` statements, then every current row of every record and
 * relation table, each value as the engine typed it. Restoring runs the
 * program, then writes the rows again through previewed changes, records
 * before relations so every relation's ends exist.
 *
 * A dump holds the current rows at one valid time, not their history: a
 * restore writes each row from the time it runs. Tables the engine creates
 * itself, and tables whose rows Connectome cannot read as records or
 * relations, are listed in the header as skipped, with the reason. Pure, so
 * `scripts/test-database-dump.mjs` checks it without a window.
 */
import {
	MAX_CHANGE_MUTATIONS,
	putRecord,
	putRelation,
	relationEnds,
	type WriteFamily,
	writeFamily,
} from "../../../rrflow/client/mutations.ts";
import type { RrdQueryRowView, RrdQueryValue } from "../../../rrflow/client/query-views.ts";
import {
	type DataReference,
	parseValue,
	type QueryValue,
	type TransactionMutation,
	value,
} from "../../../rrflow/model.ts";
import { draftFromTable, ENGINE_OWNED_PREFIX, tableStatement } from "../designer/program.ts";
import type { ImportPlan } from "../import/plan.ts";
import type { SchemaTable } from "../models/schema-graph.ts";

export const DUMP_FORMAT = "rrflow-database-dump";
export const DUMP_VERSION = 1;
/** Rows per restored change, as the Import rows tab sends them. */
export const DUMP_BATCH = 256;

/** One table the dump holds rows for. */
export interface DumpTable {
	name: string;
	model: string;
	family: WriteFamily;
	/** The `TABLE` statement that recreates it, or null with `note` saying why there is none. */
	statement: string | null;
	note?: string;
	rows: number;
}

/** A table the dump leaves out, and why. */
export interface DumpSkip {
	name: string;
	model: string;
	reason: string;
}

/** The dump's first line. */
export interface DumpHeader {
	format: typeof DUMP_FORMAT;
	version: typeof DUMP_VERSION;
	exported_at: number;
	known_at_cursor: number | null;
	schema_revision: number | null;
	/** Every statement in one program, records' tables first, or null when no table has one. */
	program: string | null;
	tables: DumpTable[];
	skipped: DumpSkip[];
}

/** One row: where it is, a relation's two ends, and its properties as the engine typed them. */
export interface DumpRow {
	table: string;
	id: string;
	from?: DataReference;
	to?: DataReference;
	properties: Record<string, RrdQueryValue>;
}

/** Fields a row carries that are not properties. */
const BUILT_IN = new Set([
	"id",
	"kind",
	"from_kind",
	"from_id",
	"to_kind",
	"to_id",
	"valid_from",
	"valid_to",
]);

const byName = (a: { name: string }, b: { name: string }) =>
	a.name < b.name ? -1 : a.name > b.name ? 1 : 0;

/**
 * Which tables a dump holds, records' tables before relations' so the program
 * defines every kind a relation names before the relation, and why the rest
 * are left out.
 */
/**
 * Keeps only the `chosen` tables of a planned dump; the rest are listed as
 * skipped, so the file says which tables it left out. `null` keeps them all.
 */
export function chooseDumpTables(
	plan: ReturnType<typeof dumpTables>,
	chosen: ReadonlySet<string> | null,
): ReturnType<typeof dumpTables> {
	if (!chosen) return plan;
	return {
		tables: plan.tables.filter((table) => chosen.has(table.name)),
		skipped: [
			...plan.skipped,
			...plan.tables
				.filter((table) => !chosen.has(table.name))
				.map((table) => ({
					name: table.name,
					model: table.model,
					reason: "not chosen for this save",
				})),
		],
	};
}

/**
 * Chosen relation tables whose declared ends are not chosen too: restoring
 * that file into an empty database leaves those relations without their
 * records.
 */
export function unchosenEnds(
	tables: SchemaTable[],
	chosen: ReadonlySet<string>,
): { table: string; ends: string[] }[] {
	return tables
		.filter((table) => chosen.has(table.name) && writeFamily(table.model) === "relation")
		.map((table) => {
			const ends = relationEnds(table);
			return {
				table: table.name,
				ends: [...new Set([...ends.from, ...ends.to])].filter((end) => !chosen.has(end)),
			};
		})
		.filter((entry) => entry.ends.length > 0);
}

export function dumpTables(tables: SchemaTable[]): {
	tables: Omit<DumpTable, "rows">[];
	skipped: DumpSkip[];
} {
	const kept: Omit<DumpTable, "rows">[] = [];
	const skipped: DumpSkip[] = [];
	for (const table of [...tables].sort(byName)) {
		if (table.name.startsWith(ENGINE_OWNED_PREFIX)) {
			skipped.push({ name: table.name, model: table.model, reason: "the engine creates it" });
			continue;
		}
		const family = writeFamily(table.model);
		if (!family) {
			skipped.push({
				name: table.name,
				model: table.model,
				reason: `Connectome cannot read ${table.model} rows as records or relations yet`,
			});
			continue;
		}
		const shaped = draftFromTable(table);
		kept.push(
			shaped.draft
				? {
						name: table.name,
						model: table.model,
						family,
						statement: tableStatement(shaped.draft),
					}
				: {
						name: table.name,
						model: table.model,
						family,
						statement: null,
						note: `no TABLE statement: ${shaped.unsupported.join("; ")}; its rows restore only into a database that already has it`,
					},
		);
	}
	kept.sort((a, b) => (a.family === b.family ? 0 : a.family === "record" ? -1 : 1));
	return { tables: kept, skipped };
}

/** The schema program for `tables`, or null when none has a statement. */
export function dumpProgram(tables: Pick<DumpTable, "statement">[]): string | null {
	const statements = tables.flatMap((table) => (table.statement ? [table.statement] : []));
	return statements.length > 0 ? `BEGIN; ${statements.join("; ")}; COMMIT;` : null;
}

function text(item: RrdQueryValue | undefined): string {
	return item && "value" in item && typeof item.value === "string" ? item.value : "";
}

/** One read row as the dump holds it. */
export function dumpRow(row: RrdQueryRowView, table: string, family: WriteFamily): DumpRow {
	const out: DumpRow = { table, id: text(row.typed.id), properties: {} };
	if (family === "relation") {
		out.from = { kind: text(row.typed.from_kind), id: text(row.typed.from_id) };
		out.to = { kind: text(row.typed.to_kind), id: text(row.typed.to_id) };
	}
	for (const [name, item] of Object.entries(row.typed)) {
		if (!BUILT_IN.has(name)) out.properties[name] = item;
	}
	return out;
}

/** The dump's text: the header line, then one line per row in the header's table order. */
export function dumpText(header: DumpHeader, rows: DumpRow[]): string {
	return [header, ...rows].map((line) => `${JSON.stringify(line)}\n`).join("");
}

export interface ReadDump {
	header: DumpHeader | null;
	/** Rows by table, in file order. */
	rows: Map<string, DumpRow[]>;
	errors: string[];
}

function isObject(input: unknown): input is Record<string, unknown> {
	return typeof input === "object" && input !== null && !Array.isArray(input);
}

/** Reads a dump's text back; a file that is not a dump has a null header and says why. */
export function readDump(source: string): ReadDump {
	const rows = new Map<string, DumpRow[]>();
	const errors: string[] = [];
	const lines = source.split(/\r?\n/);
	let header: DumpHeader | null = null;
	lines.forEach((line, index) => {
		if (!line.trim()) return;
		let parsed: unknown;
		try {
			parsed = JSON.parse(line);
		} catch (cause) {
			errors.push(`Line ${index + 1}: not valid JSON (${(cause as Error).message})`);
			return;
		}
		if (header === null) {
			if (!isObject(parsed) || parsed.format !== DUMP_FORMAT) {
				errors.push(
					"This file is not an RRFlow database dump: its first line names no dump format.",
				);
				return;
			}
			if (parsed.version !== DUMP_VERSION) {
				errors.push(
					`This dump is version ${String(parsed.version)}; Connectome reads version ${DUMP_VERSION}.`,
				);
				return;
			}
			header = parsed as unknown as DumpHeader;
			return;
		}
		if (
			!isObject(parsed) ||
			typeof parsed.table !== "string" ||
			typeof parsed.id !== "string"
		) {
			errors.push(`Line ${index + 1}: not a row (it needs a table and an id)`);
			return;
		}
		const row = parsed as unknown as DumpRow;
		const list = rows.get(row.table) ?? [];
		list.push(row);
		rows.set(row.table, list);
	});
	if (header === null && errors.length === 0) errors.push("The file is empty.");
	return { header, rows, errors };
}

/** A read value as the value a write sends; numbers stay exact or are refused. */
export function writeValue(item: RrdQueryValue): QueryValue {
	switch (item.type) {
		case "null":
			return value.null();
		case "bool":
			return value.bool(item.value);
		case "list":
			return value.list(item.value.map(writeValue));
		case "map":
			return value.map(
				Object.fromEntries(
					Object.entries(item.value).map(([key, entry]) => [key, writeValue(entry)]),
				),
			);
		default:
			return parseValue(item.type, item.value);
	}
}

/**
 * One table's rows as an import plan: one write per row, `batch` rows to a
 * change, so the Import rows tab's sender restores them. A row whose values
 * cannot be written exactly is refused here and never sent.
 */
export function planDumpTable(
	rows: DumpRow[],
	family: WriteFamily,
	kind: string,
	validFrom: number,
	batch = DUMP_BATCH,
): ImportPlan {
	const size = Math.max(1, Math.min(batch, MAX_CHANGE_MUTATIONS));
	const refused: ImportPlan["refused"] = [];
	const written: { row: number; mutation: TransactionMutation }[] = [];
	rows.forEach((row, index) => {
		const position = index + 1;
		try {
			const properties = Object.fromEntries(
				Object.entries(row.properties).map(([name, item]) => [name, writeValue(item)]),
			);
			const target = { kind, id: row.id };
			if (family === "relation") {
				if (!row.from?.id || !row.to?.id) throw new Error("a relation row needs both ends");
				written.push({
					row: position,
					mutation: putRelation(target, row.from, row.to, properties, validFrom),
				});
			} else {
				written.push({ row: position, mutation: putRecord(target, properties, validFrom) });
			}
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
