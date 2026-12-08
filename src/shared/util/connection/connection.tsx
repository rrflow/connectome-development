import type { Authentication } from "~/shared/types";
import { useConfigStore } from "~/shell/stores/config";
import { rrdOrigin } from "../text/helpers";

/**
 * Returns the currently active connection
 *
 * FIXME: Completely repulsive hack, please lord forgive me for I have sinned
 */
export function getActiveConnection() {
	const parts = location.pathname.split("/");

	parts.shift();

	if (parts[0] === "c") {
		return parts[1];
	}

	return null;
}

/** The project a window path is inside (`/runtime/<id>/…`), if any. */
export function projectOfPath(path: string): string | null {
	const [first, id] = path.split("/").filter(Boolean);
	return first === "runtime" && id ? decodeURIComponent(id) : null;
}

/** The project the window shows, if any. */
export function getActiveProject(): string | null {
	return projectOfPath(location.pathname);
}

/** The connection of the project the window shows, if any. */
export function getActiveProjectConnection() {
	const project = getActiveProject();
	return project ? getConnectionById(project) : undefined;
}

/**
 * Returns the currently active connection
 */
export function getConnection() {
	const { connections } = useConfigStore.getState();
	const activeConnection = getActiveConnection();

	return connections.find((con) => con.id === activeConnection);
}

/**
 * Returns a connection by its ID
 */
export function getConnectionById(connection: string) {
	const { connections } = useConfigStore.getState();

	return connections.find((con) => con.id === connection);
}

/**
 * Returns the active query tab
 */
export function getActiveQuery() {
	const connection = getConnection();

	return connection?.queries.find((q) => q.id === connection.activeQuery);
}

/**
 * Whether the connection names an RRD endpoint: an HTTP origin with a host.
 * Signing in happens at the engine, with the operator credential.
 */
export function isConnectionValid(auth: Authentication | undefined) {
	if (!auth?.hostname) return false;
	try {
		rrdOrigin(auth.protocol, auth.hostname);
		return true;
	} catch {
		return false;
	}
}
