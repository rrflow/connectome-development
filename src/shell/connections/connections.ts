import { useMemo } from "react";
import { GLOBAL_PAGES } from "~/shared/config/constants";
import { matchesWords } from "~/shared/lib/text";
import type { Connection, GlobalPageInfo } from "~/shared/types";
import { useFeatureFlags } from "~/shell/config/feature-flags";
import { useConfigStore } from "~/shell/stores/config";

export const useConnectionList = () => useConfigStore((state) => state.connections);

/** Every label a saved connection has, once each. */
export function useConnectionLabels(): string[] {
	const connections = useConnectionList();
	return useMemo(
		() => [...new Set(connections.flatMap(({ labels }) => labels ?? []))],
		[connections],
	);
}

/** Every tag a saved query has, once each. */
export function useSavedQueryTags(): string[] {
	const queries = useConfigStore((state) => state.savedQueries);
	return useMemo(() => [...new Set(queries.flatMap(({ tags }) => tags))], [queries]);
}

/** The pages that belong to no project and can be opened now. */
export function useAvailablePages(): GlobalPageInfo[] {
	const [flags] = useFeatureFlags();
	return useMemo(
		() => Object.values(GLOBAL_PAGES).filter((page) => !page.disabled?.({ flags })),
		[flags],
	);
}

export type FilterMode = "any" | "all";

export interface ConnectionFilter {
	/** Words of a connection's name or address. */
	search?: string;
	labels?: string[];
	/** Whether a connection has to have one of the labels, or all of them. */
	labelMode?: FilterMode;
	/** False turns the labels around: the connections that do not match are shown. */
	labelInclude?: boolean;
}

export function isFound(connection: Connection, filter: ConnectionFilter): boolean {
	const { search = "", labels = [], labelMode = "any", labelInclude = true } = filter;
	const { name, endpoint } = connection;
	const has = (label: string) => connection.labels?.includes(label) ?? false;
	const labelled = labelMode === "any" ? labels.some(has) : labels.every(has);
	if (labels.length > 0 && labelled !== labelInclude) return false;
	return matchesWords(search, name) || matchesWords(search, endpoint.host);
}

/** The saved connections a filter finds. */
export function useFoundConnections(filter: ConnectionFilter): Connection[] {
	const connections = useConnectionList();
	const { search, labels, labelMode, labelInclude } = filter;
	return useMemo(
		() =>
			connections.filter((connection) =>
				isFound(connection, { search, labels, labelMode, labelInclude }),
			),
		[connections, search, labels, labelMode, labelInclude],
	);
}
