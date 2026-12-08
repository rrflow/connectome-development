import type { RrdQueryRowView, RrdQueryView } from "../../../rrflow/client/query-views.ts";
import { READ_LIMIT, readCount, tableCountQuery, tableRowsQuery } from "./row-query.ts";

/** What reading a whole table needs from the session: one rrflowQL read. */
interface Reader {
	query(text: string): Promise<RrdQueryView>;
}

/** The engine's count of a table's current rows at `now`, or undefined when it gives none. */
export async function countTable(
	client: Reader,
	source: string,
	table: string,
	now: number,
): Promise<number | undefined> {
	return readCount(await client.query(tableCountQuery(source, table, "", now)));
}

/**
 * Every current row of a table at `now`, read in READ_LIMIT windows with
 * OFFSET until the engine's count is reached or a window comes back empty.
 * A window the engine's output limit cut short is continued from where it
 * stopped, since OFFSET counts rows.
 */
export async function readTable(
	client: Reader,
	source: string,
	table: string,
	total: number,
	now: number,
	onProgress?: (read: number) => void,
): Promise<RrdQueryRowView[]> {
	const rows: RrdQueryRowView[] = [];
	while (rows.length < total) {
		const view = await client.query(
			tableRowsQuery(source, table, "", READ_LIMIT, now, undefined, rows.length),
		);
		if (view.returned_rows === 0) break;
		rows.push(...view.rows);
		onProgress?.(rows.length);
	}
	return rows;
}
