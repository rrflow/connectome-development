import type { QueryClient } from "@tanstack/react-query";
import { useConfigStore } from "~/config/stores/config";
import { adapter } from "~/platform/current-adapter";
import { holdSession } from "~/rrflow/connection/closed-sessions";
import { deleteProjectData, type ProjectDeletionPlan } from "~/rrflow/projects/deletion";
import { connectionProject } from "~/rrflow/projects/instances";
import { NAMESPACES_QUERY_KEY, releaseProject } from "~/rrflow/projects/namespaces";
import { type ListedProject, rowControls } from "~/rrflow/projects/project-manager";
import { discardScratchFolder } from "~/rrflow/projects/scratch";
import { useServingStore } from "~/rrflow/projects/serving";
import { describeRrdError } from "~/rrflow/runtime";
import { RrdSessionClient, sessionQueryKey } from "~/rrflow/session";
import { persistCurrentConfig } from "~/shell/sync/sync";

/** The query every screen that lists project instances shares. */
export const INSTANCES_QUERY_KEY = ["project-instances"] as const;

/** The saved connections that open `project`. */
export function projectConnections(project: string) {
	return useConfigStore
		.getState()
		.connections.filter((connection) => connectionProject(connection) === project);
}

/** Closes every native session that reaches `project`, before its engine goes away. */
export async function disconnectProject(project: string, queryClient: QueryClient) {
	for (const profile of projectConnections(project)) {
		holdSession(profile.id);
		await new RrdSessionClient(profile.id).disconnect();
		queryClient.setQueryData(sessionQueryKey(profile.id), null);
	}
}

/**
 * Removes a project from Connectome, the one way it is removed anywhere in
 * the app. Its sessions are closed, it is stopped if
 * Connectome started it (other projects in its engine keep running; an instance started elsewhere keeps running), and its saved
 * connections leave the list and the saved configuration. Nothing in the
 * project's folder is deleted.
 *
 * A project that is starting or stopping is refused before anything is done,
 * with the reason its row shows. If the native side refuses after that, the
 * project stays listed and its sessions reconnect when it is next opened. If
 * the removal cannot be saved, its connections are put back so it stays
 * listed with that error; it has already been stopped by then, and
 * the error says so.
 *
 * A scratch project is deleted with its folder instead: it was only ever
 * Connectome's.
 */
export async function removeProject(
	{ project, scratch }: Pick<ListedProject, "project" | "scratch">,
	queryClient: QueryClient,
) {
	const instance = useServingStore.getState().instances[project];
	const blocked = instance && rowControls(instance, undefined, false).removeBlocked;
	if (blocked) throw new Error(blocked);
	// A session is closed through its engine, so before the engine is stopped.
	await disconnectProject(project, queryClient);
	if (scratch) {
		await discardScratchFolder(project);
		await forgetConnections(
			project,
			queryClient,
			"The scratch project is deleted, but Connectome could not save that, so it is still listed",
		);
		return;
	}
	const stopped = await adapter.forgetProject(project);
	// A project another process still serves keeps its place in the engine.
	if (instance?.origin !== "elsewhere" || instance.state !== "ready") {
		await releaseProject(project);
	}
	await forgetConnections(
		project,
		queryClient,
		`${stopped ? "The project was stopped, but the" : "The"} removal could not be saved, so the project is still listed`,
	);
}

/**
 * Deletes a stopped project's data for good, then its saved connections. The
 * engine goes first and may refuse: until its data is gone nothing is
 * forgotten here. It takes the project out of its own lists itself.
 */
export async function deleteProject(
	project: string,
	plan: ProjectDeletionPlan,
	name: string,
	queryClient: QueryClient,
) {
	await disconnectProject(project, queryClient);
	await deleteProjectData(project, plan, name);
	await adapter.forgetProject(project);
	await forgetConnections(
		project,
		queryClient,
		"The project's data is deleted, but Connectome could not save that, so it is still listed",
	);
}

/** Takes a project's saved connections off the list, or says why they are still on it. */
async function forgetConnections(project: string, queryClient: QueryClient, unsaved: string) {
	const { connections, removeConnection, setConnections } = useConfigStore.getState();
	for (const connection of projectConnections(project)) {
		removeConnection(connection.id);
	}
	try {
		await persistCurrentConfig();
	} catch (cause) {
		setConnections(connections);
		throw new Error(`${unsaved}: ${describeRrdError(cause)}`);
	} finally {
		await queryClient.invalidateQueries({ queryKey: NAMESPACES_QUERY_KEY });
		await queryClient.invalidateQueries({ queryKey: INSTANCES_QUERY_KEY });
	}
}
