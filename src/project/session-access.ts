import { useQuery } from "@tanstack/react-query";
import { RrdRuntimeClient } from "~/rrflow/runtime";
import { call } from "~/rrflow/session";
import {
	operationActions,
	refusedChanges,
	type SessionAccess,
	type SessionPermissions,
	VIEW_NEEDS,
} from "~/rrflow/views";
import { useProject } from "./context";

/**
 * What the engine says about who may call what, for the view at `path`: the
 * permission each operation needs, from its catalogue, and the permissions this
 * window's sign-in holds. Nothing is asked of the engine for a view that names
 * no operations, or before the window has a session; until both answers are
 * in, nothing is held back.
 */
export function useSessionAccess(path: string): SessionAccess {
	const { endpoint, connection, handshake, client, session, sessionKey } = useProject();
	const judged = path in VIEW_NEEDS && Boolean(session);
	// The same read the view gate makes, under the same key, so it is made once.
	const catalogue = useQuery({
		queryKey: [
			"rrd-catalogue",
			endpoint,
			connection.runtimeInstance,
			connection.runtimeSshHost,
		],
		enabled: judged && Boolean(handshake),
		staleTime: Number.POSITIVE_INFINITY,
		retry: false,
		queryFn: () =>
			new RrdRuntimeClient(
				endpoint,
				connection.runtimeInstance,
				connection.runtimeSshHost,
			).catalogue(),
	});
	const permissions = useQuery({
		queryKey: ["rrd-session-permissions", sessionKey],
		enabled: judged,
		staleTime: 30_000,
		retry: false,
		queryFn: () =>
			call<SessionPermissions>("rrd_session_permissions", { profile: client.profile }),
	});
	return {
		actions: operationActions(catalogue.data?.endpoints ?? []),
		permissions: permissions.data,
	};
}

/** Whether this session may make the changes the view at `path` offers. */
export function useMayChange(path: string): boolean {
	return refusedChanges(path, useSessionAccess(path)).length === 0;
}
