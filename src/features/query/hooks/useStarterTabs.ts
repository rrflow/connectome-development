import { useEffect } from "react";
import type { RrdDatabaseView } from "~/rrflow/session";
import type { QueryTab } from "~/shared/types";
import { getConnectionById } from "~/shared/util/connection/connection";
import { useConfigStore } from "~/shell/stores/config";
import { starterTabs } from "../services/starters";
import { useQueryWorkspace, useWorkspaceConnection } from "./useQueryWorkspace";

/** A console holds nothing yet: no tab, or only tabs with no text and no file. */
const untouched = (queries: QueryTab[]) =>
	queries.every((tab) => tab.type === "config" && !tab.query.trim());

/**
 * Replaces an untouched console's empty tabs with the starter scripts, as a new
 * console used to open with its welcome scripts. When the schema could not be
 * read, an empty console keeps (or gets) one empty tab.
 */
function openStarterTabs(connection: string, view: RrdDatabaseView | null) {
	const { addQueryTab, removeQueryTab, setActiveQueryTab } = useConfigStore.getState();
	const queries = getConnectionById(connection)?.queries ?? [];
	if (!untouched(queries)) return;
	if (!view) {
		if (queries.length === 0) addQueryTab(connection, { type: "config" });
		return;
	}
	for (const tab of queries) removeQueryTab(connection, tab.id);
	for (const tab of starterTabs(view)) addQueryTab(connection, { type: "config", ...tab });
	const first = getConnectionById(connection)?.queries[0]?.id;
	if (first) setActiveQueryTab(connection, first);
}

/** An untouched console opens with the starter scripts once the schema is known. */
export function useStarterTabs() {
	const { connection, schema } = useQueryWorkspace();
	const empty = useWorkspaceConnection((c) => untouched(c?.queries ?? []));
	useEffect(() => {
		if (empty && schema !== undefined) openStarterTabs(connection, schema);
	}, [empty, schema, connection]);
}
