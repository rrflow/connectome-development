import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { isTauri } from "@tauri-apps/api/core";
import { duplicateProfile } from "~/rrflow/client/runtime-profile";
import { connectionProject } from "~/rrflow/projects/instances";
import { projectRows, rowControls } from "~/rrflow/projects/project-manager";
import { describeRrdError } from "~/rrflow/runtime";
import { RrdSessionClient, sessionQueryKey } from "~/rrflow/session";
import { newId } from "~/shared/lib/values";
import { useConfirmation } from "~/shared/ui/confirm/ConfirmationProvider";
import { showError } from "~/shared/ui/notices/notify";
import type { Connection } from "~/shell/config/model/connection";
import { persistCurrentConfig } from "~/shell/config/sync";
import { useConfigStore } from "~/shell/stores/config";
import { useServingStore } from "~/shell/stores/serving";
import { RemovalStatement, removalTitle } from "./ProjectRow";
import { removeProject } from "./project-actions";

/** Saves the configuration, or puts `connections` back and says what was not saved. */
async function persistOrRestore(connections: Connection[], what: string) {
	try {
		await persistCurrentConfig();
	} catch (cause) {
		useConfigStore.getState().setConnections(connections);
		throw new Error(`${what} could not be saved: ${describeRrdError(cause)}`);
	}
}

/**
 * Saves a copy of a profile under a new id and a name no other profile has.
 * The copy is saved at once, so it survives a reload, and it opens no session.
 */
export async function duplicateConnection(connection: Connection): Promise<Connection> {
	const { connections, addConnection } = useConfigStore.getState();
	const copy = duplicateProfile(
		connection,
		connections.map((saved) => saved.name),
		newId(),
	);
	addConnection(copy);
	await persistOrRestore(connections, `The copy of ${connection.name}`);
	return copy;
}

/**
 * Removes one saved profile. Its own session is closed first, through the
 * engine; the engine itself, its project folder and every other profile are
 * left as they are.
 */
export async function removeProfile(connection: Connection, queryClient: QueryClient) {
	if (isTauri()) {
		await new RrdSessionClient(connection.id).disconnect();
		queryClient.setQueryData(sessionQueryKey(connection.id), null);
	}
	const { connections, removeConnection } = useConfigStore.getState();
	removeConnection(connection.id);
	await persistOrRestore(connections, `Removing ${connection.name}`);
}

/**
 * The one way a saved profile is removed. The last profile of a project
 * Connectome manages removes the project, with the project manager's
 * statement of what happens; any other profile is removed alone.
 */
export function useConnectionRemoval(connection: Connection) {
	const queryClient = useQueryClient();
	const instances = useServingStore((state) => state.instances);
	const saved = useConfigStore((state) => state.connections);
	const project = connectionProject(connection);
	const siblings = project
		? saved.filter(
				(other) => other.id !== connection.id && connectionProject(other) === project,
			)
		: [];
	const [row] =
		project && siblings.length === 0
			? projectRows(
					[{ project, name: connection.name, scratch: connection.runtimeScratch }],
					[],
					instances,
				)
			: [];
	// The same rule the manager's row applies: not while it is starting or stopping.
	const blocked = row ? rowControls(row.instance, undefined, false).removeBlocked : undefined;

	const remove = useConfirmation({
		title: row ? removalTitle(row) : `Remove ${connection.name}?`,
		message: row ? (
			<RemovalStatement row={row} />
		) : siblings.length > 0 ? (
			`Only this saved profile is removed. ${siblings.length} other saved ${siblings.length === 1 ? "profile opens" : "profiles open"} the same project, and the engine keeps running.`
		) : (
			"Only this saved profile is removed. The engine it reaches keeps running."
		),
		dismissText: row ? "Keep project" : "Keep it",
		confirmText: row ? "Remove project" : "Remove profile",
		onConfirm() {
			const done = row
				? removeProject(row, queryClient)
				: removeProfile(connection, queryClient);
			done.catch((cause) =>
				showError({
					title: `${connection.name} was not removed`,
					content: describeRrdError(cause),
				}),
			);
		},
	});

	return { remove, blocked, removesProject: Boolean(row) };
}
