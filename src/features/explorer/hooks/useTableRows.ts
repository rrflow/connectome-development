import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { RrdQueryView } from "~/rrflow/client/query-views";
import {
	type RowPage,
	readCount,
	tableCountQuery,
	tablePageQuery,
} from "~/rrflow/client/row-query";
import { useExplorerWorkspace } from "./useExplorerWorkspace";

export interface TableRows {
	/** How many rows the filter admits now. */
	total: number;
	/** One page of them, read at the cursor the count was read at. */
	view: RrdQueryView;
}

/**
 * One page of the rows the engine holds now for a table, narrowed by a WHERE
 * filter and ordered by the engine, with how many rows the filter admits. The
 * count is read first at the newest state, and the page at the same valid time
 * and cursor, so the total and the page always agree.
 */
export function useTableRows(
	source: string | undefined,
	table: string,
	filter: string,
	page: RowPage,
) {
	const { client, sessionKey } = useExplorerWorkspace();
	return useQuery({
		queryKey: [
			"explorer-rows",
			sessionKey,
			source,
			table,
			filter,
			page.order?.fields.join(","),
			page.order?.descending,
			page.limit,
			page.offset,
		],
		enabled: source !== undefined,
		placeholderData: keepPreviousData,
		retry: false,
		queryFn: async (): Promise<TableRows> => {
			if (!source) throw new Error(`${table} has no row source`);
			const validAt = Date.now();
			const counted = await client.query(
				tableCountQuery(source, table, filter, { validAt, knownAt: "HEAD" }),
			);
			const total = readCount(counted);
			if (total === undefined) throw new Error(`The engine returned no count for ${table}`);
			const view = await client.query(
				tablePageQuery(source, table, filter, page, {
					validAt,
					knownAt: counted.known_at_cursor,
				}),
			);
			return { total, view };
		},
	});
}
