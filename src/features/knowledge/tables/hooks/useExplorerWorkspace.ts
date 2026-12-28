import { useQuery } from "@tanstack/react-query";
import { createContext, useContext } from "react";
import { schemaQueryKey } from "~/rrflow/client/schema-views";
import type { RrdSchemaView, RrdSessionClient } from "~/rrflow/session";

/** What the Explorer works on, given by the route that mounts it. */
export interface ExplorerWorkspace {
	/** The project's connection, which keeps the Explorer's pins and layout. */
	connection: string;
	client: RrdSessionClient;
	/** Changes whenever the session does, so cached reads never cross sessions. */
	sessionKey: string;
	/** Opens another view of the project by its path under the project. */
	open: (path: string) => void;
}

export const ExplorerContext = createContext<ExplorerWorkspace | null>(null);

export function useExplorerWorkspace(): ExplorerWorkspace {
	const workspace = useContext(ExplorerContext);
	if (!workspace) throw new Error("the Explorer was rendered without its workspace");
	return workspace;
}

/** The project's schema; the inspector and the Schema view read it under the same key. */
export function useSchema() {
	const { client, sessionKey } = useExplorerWorkspace();
	return useQuery<RrdSchemaView>({
		queryKey: schemaQueryKey(sessionKey),
		queryFn: () => client.schema(),
		retry: false,
	});
}

/**
 * The engine's query indexes, from the storage read the Storage view caches
 * under the same key; the Explorer marks the columns they cover.
 */
export function useQueryIndexes() {
	const { client, sessionKey } = useExplorerWorkspace();
	return useQuery({
		queryKey: ["rrd-storage", sessionKey],
		queryFn: () => client.storage(),
		retry: false,
		staleTime: 30_000,
		select: (storage) => storage.query_indexes,
	});
}
