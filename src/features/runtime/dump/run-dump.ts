/*
 * Writes a database to a dump and restores one, through the same session
 * calls every other view uses: rrflowQL reads for the rows, one transaction
 * program for the schema, previewed changes for the rows. Holds no window
 * code, so the live proof runs it against a real engine.
 */
import type { RrdQueryView } from "../../../rrflow/client/query-views.ts";
import { countTable, readTable } from "../../../rrflow/client/read-table.ts";
import { rowSource } from "../../../rrflow/client/row-query.ts";
import { type ChangeSender, type ImportOutcome, runImport } from "../import/run.ts";
import type { SchemaTable } from "../models/schema-graph.ts";
import {
	chooseDumpTables,
	DUMP_FORMAT,
	DUMP_VERSION,
	type DumpHeader,
	type DumpRow,
	dumpProgram,
	dumpRow,
	dumpTables,
	dumpText,
	planDumpTable,
	type ReadDump,
} from "./database-dump.ts";

/** The session calls a dump needs. */
export interface DumpClient<Preview> extends ChangeSender<Preview> {
	query(text: string): Promise<RrdQueryView>;
	queryProgram(program: string): Promise<{ state: string; canonical_program: string }>;
}

/** What the schema read gives a dump. */
export interface DumpSchema {
	known_at_cursor: number | null;
	schema_revision: number | null;
	tables: SchemaTable[];
}

/** A finished dump: its text and header, and rows the engine counted but did not return. */
export interface DumpFile {
	text: string;
	header: DumpHeader;
	short: { table: string; counted: number; read: number }[];
}

/**
 * Reads every table the dump holds at one valid time, `now`; with `chosen`,
 * only those tables, and the header lists the rest as not chosen.
 */
export async function exportDatabase(
	client: Pick<DumpClient<unknown>, "query">,
	schema: DumpSchema,
	now: number,
	progress: (table: string, read: number) => void = () => undefined,
	chosen: ReadonlySet<string> | null = null,
): Promise<DumpFile> {
	const plan = chooseDumpTables(dumpTables(schema.tables), chosen);
	const rows: DumpRow[] = [];
	const short: DumpFile["short"] = [];
	const tables: DumpHeader["tables"] = [];
	for (const table of plan.tables) {
		const source = rowSource(table.model) as string;
		const counted = await countTable(client, source, table.name, now);
		if (counted === undefined) throw new Error(`The engine did not count ${table.name}.`);
		const read = await readTable(client, source, table.name, counted, (done) =>
			progress(table.name, done),
		);
		if (read.length !== counted.total) {
			short.push({ table: table.name, counted: counted.total, read: read.length });
		}
		rows.push(...read.map((row) => dumpRow(row, table.name, table.family)));
		tables.push({ ...table, rows: read.length });
	}
	const header: DumpHeader = {
		format: DUMP_FORMAT,
		version: DUMP_VERSION,
		exported_at: now,
		known_at_cursor: schema.known_at_cursor,
		schema_revision: schema.schema_revision,
		program: dumpProgram(tables),
		tables,
		skipped: plan.skipped,
	};
	return { text: dumpText(header, rows), header, short };
}

/** What a restore did, table by table. */
export interface RestoreOutcome {
	/** The schema program's end state, or null when the dump has none. */
	schema: { state: string } | { refused: string } | null;
	tables: { table: string; rows: number; outcome: ImportOutcome; refusedHere: number }[];
}

/**
 * Runs the dump's schema program, then writes each table's rows from
 * `validFrom`, in the header's order. A refused schema program stops the
 * restore, since the rows would land in tables it did not shape.
 */
export async function restoreDatabase<Preview>(
	client: DumpClient<Preview>,
	dump: ReadDump,
	validFrom: number,
	progress: (table: string, done: number, total: number) => void = () => undefined,
): Promise<RestoreOutcome> {
	const header = dump.header;
	if (!header) throw new Error(dump.errors[0] ?? "This file is not an RRFlow database dump.");
	const outcome: RestoreOutcome = { schema: null, tables: [] };
	if (header.program) {
		try {
			const result = await client.queryProgram(header.program);
			outcome.schema = { state: result.state };
			if (result.state !== "committed") return outcome;
		} catch (failure) {
			outcome.schema = { refused: client.describe(failure) };
			return outcome;
		}
	}
	for (const table of header.tables) {
		const rows = dump.rows.get(table.name) ?? [];
		const plan = planDumpTable(rows, table.family, table.name, validFrom);
		const result = await runImport(plan, client, (done, total) =>
			progress(table.name, done, total),
		);
		outcome.tables.push({
			table: table.name,
			rows: rows.length,
			outcome: { ...result, refused: [...plan.refused, ...result.refused] },
			refusedHere: plan.refused.length,
		});
	}
	return outcome;
}
