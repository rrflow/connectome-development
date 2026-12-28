import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import type { RrdDatabaseView } from "../../rrflow/session.ts";

/** Table names of the open project's most recent database read, joined by newlines. */
export function cachedTables(
	client: Pick<QueryClient, "getQueryCache">,
	project: string | undefined,
) {
	if (!project) return "";
	const reads = client
		.getQueryCache()
		.findAll({ queryKey: ["rrd-database"] })
		.filter((query) => String(query.queryKey[1] ?? "").startsWith(`${project}:`))
		.filter((query) => query.state.data)
		.sort((left, right) => right.state.dataUpdatedAt - left.state.dataUpdatedAt);
	const database = reads[0]?.state.data as RrdDatabaseView | undefined;
	// A name can be used by tables of two models; the palette offers it once.
	return [...new Set((database?.tables ?? []).map((table) => table.name))].join("\n");
}

/**
 * The open project's tables, from the database read its layout keeps while
 * the project is open (`rrd-database`, keyed by a session key that starts with
 * the project id), so the palette needs no engine call of its own.
 */
export function useProjectTables(project: string | undefined): string[] {
	const client = useQueryClient();
	const [names, setNames] = useState(() => cachedTables(client, project));
	useEffect(() => {
		setNames(cachedTables(client, project));
		return client.getQueryCache().subscribe(() => setNames(cachedTables(client, project)));
	}, [project]);
	return useMemo(() => (names ? names.split("\n") : []), [names]);
}
