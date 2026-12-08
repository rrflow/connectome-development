import type { RrdQueryRowView, RrdQueryView } from "./query-views.ts";
import {
	READ_LIMIT,
	type ReadPoint,
	readCount,
	tableCountQuery,
	tablePageQuery,
} from "./row-query.ts";

/** What reading a whole table needs from the session: one rrflowQL read. */
interface Reader {
	query(text: string): Promise<RrdQueryView>;
}

/** A table's row count and the read point every later page of it reads at. */
export interface TableCount {
	total: number;
	at: ReadPoint;
}

/**
 * The engine's count of a table's current rows at `validAt`, at the newest
 * state, with the cursor it was counted at; undefined when it gives none.
 */
export async function countTable(
	client: Reader,
	source: string,
	table: string,
	validAt: number,
): Promise<TableCount | undefined> {
	const view = await client.query(
		tableCountQuery(source, table, "", { validAt, knownAt: "HEAD" }),
	);
	const total = readCount(view);
	return total === undefined
		? undefined
		: { total, at: { validAt, knownAt: view.known_at_cursor } };
}

/**
 * Every row of a table at the read point it was counted at, read in
 * READ_LIMIT pages with OFFSET until the count is reached or a page comes
 * back empty. A page the engine's output limit cut short is continued from
 * where it stopped, since OFFSET counts rows.
 */
export async function readTable(
	client: Reader,
	source: string,
	table: string,
	{ total, at }: TableCount,
	onProgress?: (read: number) => void,
): Promise<RrdQueryRowView[]> {
	const rows: RrdQueryRowView[] = [];
	while (rows.length < total) {
		const view = await client.query(
			tablePageQuery(
				source,
				table,
				"",
				{ order: null, limit: READ_LIMIT, offset: rows.length },
				at,
			),
		);
		if (view.returned_rows === 0) break;
		rows.push(...view.rows);
		onProgress?.(rows.length);
	}
	return rows;
}
