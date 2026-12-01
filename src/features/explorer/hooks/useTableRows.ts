import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { tableRowsQuery } from "../services/row-query";
import { useExplorerWorkspace } from "./useExplorerWorkspace";

/** The rows the engine holds now for one table, narrowed by a WHERE filter. */
export function useTableRows(source: string | undefined, table: string, filter: string) {
	const { client, sessionKey } = useExplorerWorkspace();
	return useQuery({
		queryKey: ["explorer-rows", sessionKey, source, table, filter],
		enabled: source !== undefined,
		placeholderData: keepPreviousData,
		retry: false,
		queryFn: () => {
			if (!source) throw new Error(`${table} has no row source`);
			return client.query(tableRowsQuery(source, table, filter));
		},
	});
}
