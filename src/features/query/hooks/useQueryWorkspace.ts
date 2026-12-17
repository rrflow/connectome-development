import { createContext, useContext } from "react";
import { useShallow } from "zustand/react/shallow";
import type { RrdDatabaseView, RrdSessionClient } from "~/rrflow/session";
import type { Connection } from "~/shell/config/model/connection";
import type { QueryTab } from "~/shell/config/model/queries";
import { useConfigStore } from "~/shell/stores/config";

/**
 * What the Query view works on, given by whoever mounts it: the project's
 * connection, which holds the tabs, saved queries and history, and the engine
 * session queries run through. The view never opens a session of its own.
 */
export interface QueryWorkspace {
	connection: string;
	/** The engine session, or null when this window has none. */
	client: RrdSessionClient | null;
	/** Changes whenever the session does, so cached reads never cross sessions. */
	sessionKey: string;
	/**
	 * The engine's schema, which the starters, completion and the graph read:
	 * undefined while it loads, null when it could not be read.
	 */
	schema: RrdDatabaseView | null | undefined;
	/** Why nothing can run here, said wherever a result would be. */
	unavailable: string | null;
	/** Called after a transaction program commits, so schema reads refresh. */
	onProgramCommitted?: () => Promise<void> | void;
}

export const QueryWorkspaceContext = createContext<QueryWorkspace | null>(null);

export function useQueryWorkspace(): QueryWorkspace {
	const workspace = useContext(QueryWorkspaceContext);
	if (!workspace) throw new Error("the Query view was rendered outside its workspace");
	return workspace;
}

/** Fields of the workspace's connection. */
export function useWorkspaceConnection<T>(selector: (connection?: Connection) => T): T {
	const { connection } = useQueryWorkspace();
	return useConfigStore(
		useShallow((state) => selector(state.connections.find((entry) => entry.id === connection))),
	);
}

/** The tab the editor shows. */
export function useActiveTab(): QueryTab | undefined {
	return useWorkspaceConnection((connection) =>
		connection?.queries.find((tab) => tab.id === connection.activeQuery),
	);
}
