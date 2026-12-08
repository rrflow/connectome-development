import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
	READ_LIMIT,
	type RowOrder,
	readCount,
	tableCountQuery,
	tableRowsQuery,
} from "~/rrflow/client/row-query";
import { useExplorerWorkspace } from "./useExplorerWorkspace";

/**
 * One window of the rows the engine holds now for one table: up to
 * READ_LIMIT rows from `offset`, narrowed by a WHERE filter and, when `order`
 * is given, read in that order.
 */
export function useTableRows(
	source: string | undefined,
	table: string,
	filter: string,
	order?: RowOrder,
	offset = 0,
) {
	const { client, sessionKey } = useExplorerWorkspace();
	return useQuery({
		queryKey: [
			"explorer-rows",
			sessionKey,
			source,
			table,
			filter,
			order?.field,
			order?.descending,
			offset,
		],
		enabled: source !== undefined,
		placeholderData: keepPreviousData,
		retry: false,
		queryFn: () => {
			if (!source) throw new Error(`${table} has no row source`);
			return client.query(
				tableRowsQuery(source, table, filter, READ_LIMIT, Date.now(), order, offset),
			);
		},
	});
}

/**
 * How many current rows the table holds that the filter admits, counted by
 * the engine with COUNT(*). Undefined until the count arrives or when the
 * engine refuses it; the Explorer then pages over the rows it has read.
 */
export function useTableCount(source: string | undefined, table: string, filter: string) {
	const { client, sessionKey } = useExplorerWorkspace();
	return useQuery({
		queryKey: ["explorer-count", sessionKey, source, table, filter],
		enabled: source !== undefined,
		placeholderData: keepPreviousData,
		retry: false,
		queryFn: async () => {
			if (!source) throw new Error(`${table} has no row source`);
			const view = await client.query(tableCountQuery(source, table, filter));
			const count = readCount(view);
			if (count === undefined) throw new Error(`The engine returned no count for ${table}`);
			return count;
		},
	});
}
