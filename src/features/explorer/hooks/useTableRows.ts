import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { READ_LIMIT, type RowOrder, tableRowsQuery } from "../services/row-query";
import { useExplorerWorkspace } from "./useExplorerWorkspace";

/**
 * The rows the engine holds now for one table, narrowed by a WHERE filter and,
 * when `order` is given, read in that order.
 */
export function useTableRows(
	source: string | undefined,
	table: string,
	filter: string,
	order?: RowOrder,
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
		],
		enabled: source !== undefined,
		placeholderData: keepPreviousData,
		retry: false,
		queryFn: () => {
			if (!source) throw new Error(`${table} has no row source`);
			return client.query(
				tableRowsQuery(source, table, filter, READ_LIMIT, Date.now(), order),
			);
		},
	});
}
