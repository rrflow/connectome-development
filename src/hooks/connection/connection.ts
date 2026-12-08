import { unique } from "radash";
import { useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { GLOBAL_PAGES } from "~/shared/config/constants";
import { Connection, GlobalCondition, GlobalPage, GlobalPageInfo } from "~/shared/types";
import { useFeatureFlags } from "~/shared/util/config/feature-flags";
import { fuzzyMatch } from "~/shared/util/text/helpers";
import { useConfigStore } from "~/shell/stores/config";

/**
 * Return a list of all connections
 */
export function useConnectionList() {
	return useConfigStore((s) => s.connections);
}

/**
 * Select fields from all connections
 *
 * @param selector A function to select fields from a connection
 */
export function useConnections<T>(selector: (con: Connection) => T): T[] {
	return useConfigStore(
		useShallow((s) => {
			return s.connections.map(selector);
		}),
	);
}

/**
 * Returns a list of all used connection labels
 */
export function useConnectionLabels() {
	const labels = useConfigStore((s) => s.connections.flatMap((c) => c.labels ?? []));

	return unique(labels);
}

/**
 * Returns a mapping of available global pages
 */
export function useAvailablePages(): Partial<Record<GlobalPage, GlobalPageInfo>> {
	const [flags] = useFeatureFlags();

	return useMemo(() => {
		const draft: Partial<Record<GlobalPage, GlobalPageInfo>> = { ...GLOBAL_PAGES };
		const condition: GlobalCondition = { flags };

		for (const { id, disabled } of Object.values(draft)) {
			if (disabled?.(condition)) {
				delete draft[id];
			}
		}

		return draft;
	}, [flags]);
}

/**
 * Returns a list of all saved query tags
 */
export function useSavedQueryTags() {
	const queries = useConfigStore((s) => s.savedQueries);

	return useMemo(() => {
		return unique(queries.flatMap((q) => q.tags));
	}, [queries]);
}

export type FilterMode = "any" | "all";

export interface ConnectionFilter {
	search?: string;
	labels?: string[];
	labelMode?: FilterMode;
	labelInclude?: boolean;
}

/**
 * Retrieve the filtered user connections for the overview
 */
export function useConnectionOverview({
	search = "",
	labels = [],
	labelMode = "any",
	labelInclude = true,
}: ConnectionFilter) {
	const connections = useConnectionList();
	const [userConnections, isEmpty] = useMemo(() => {
		const userConnections = filterConnections(
			connections,
			search,
			labels,
			labelMode,
			labelInclude,
		);

		const isEmpty = userConnections.length === 0;

		return [userConnections, isEmpty] as const;
	}, [connections, search, labels, labelMode, labelInclude]);

	return {
		isEmpty,
		userConnections,
	};
}

/**
 * Filters connections based on search term and selected labels with filtering modes
 */
function filterConnections(
	list: Connection[],
	search: string,
	labels: string[],
	labelMode: FilterMode = "any",
	labelInclude = true,
) {
	if (!search && labels.length === 0) {
		return list;
	}

	return list.filter((target) => {
		// Label filtering
		if (labels.length > 0) {
			const matches =
				labelMode === "any"
					? labels.some((label) => target.labels?.includes(label))
					: labels.every((label) => target.labels?.includes(label));

			if (matches !== labelInclude) {
				return false;
			}
		}

		// Search filtering
		if (search) {
			const needle = search.toLowerCase();
			const name = target.name.toLowerCase();
			const hostname = target.authentication.hostname.toLowerCase();

			if (!fuzzyMatch(needle, name) && !fuzzyMatch(needle, hostname)) {
				return false;
			}
		}

		return true;
	});
}
