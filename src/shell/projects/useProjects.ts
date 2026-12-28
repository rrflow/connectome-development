import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import { useConfigStore } from "~/config/stores/config";
import { adapter } from "~/platform/current-adapter";
import { connectionProject } from "~/rrflow/projects/instances";
import { listNamespaces, NAMESPACES_QUERY_KEY } from "~/rrflow/projects/namespaces";
import { byNamespace, type ListedProject, projectRows } from "~/rrflow/projects/project-manager";
import { useServingStore } from "~/rrflow/projects/serving";
import { INSTANCES_QUERY_KEY } from "./project-actions";

/**
 * Every project there is to manage: the saved ones, the ones being `added`
 * now, and those the engine keeps in a namespace, each with its real state.
 */
export function useProjects(added: ListedProject[]) {
	const connections = useConfigStore((state) => state.connections);
	const checkSeconds = useConfigStore((state) => state.settings.serving.instanceCheckSeconds);
	const instances = useServingStore((state) => state.instances);
	const saved = useMemo(
		() =>
			connections.flatMap((connection) => {
				const project = connectionProject(connection);
				return project
					? [
							{
								project,
								name: connection.name,
								servedAs: connection.runtimeName,
								ownEngine: connection.runtimeOwnEngine,
								scratch: connection.runtimeScratch,
							},
						]
					: [];
			}),
		[connections],
	);
	// The engine's own list of namespaces and what is kept in each.
	const kept = useQuery({
		queryKey: NAMESPACES_QUERY_KEY,
		queryFn: listNamespaces,
		enabled: adapter.isServeSupported,
		refetchInterval: checkSeconds * 1000,
	});
	const known = useMemo(
		() => [
			...new Set([
				...saved.map((entry) => entry.project),
				...(kept.data ?? []).flatMap((namespace) =>
					namespace.projects.map((entry) => entry.project_root),
				),
			]),
		],
		[saved, kept.data],
	);
	// Paused while the window is hidden and read at once when it is shown
	// again (`bindQueryFocus`); the pace is the Serving setting.
	const status = useQuery({
		queryKey: [...INSTANCES_QUERY_KEY, known],
		queryFn: () => adapter.projectInstances(known),
		enabled: adapter.isServeSupported,
		refetchInterval: checkSeconds * 1000,
	});
	useEffect(() => {
		if (status.data) useServingStore.getState().applyStatus(status.data);
	}, [status.data]);
	const rows = useMemo(
		() => projectRows(saved, added, instances, kept.data),
		[saved, added, instances, kept.data],
	);
	const groups = useMemo(() => byNamespace(rows, kept.data), [rows, kept.data]);
	const namespaces = groups.map((group) => group.namespace);
	const problems = [
		{ title: "Connectome could not read the engine's namespaces", error: kept.error },
		{ title: "Connectome could not read the project instances", error: status.error },
	].filter((problem) => problem.error);
	return { saved, rows, groups, namespaces, problems };
}
