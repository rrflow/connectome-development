import { useConfigStore } from "~/shell/stores/config";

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
 * Returns a connection by its ID
 */
export function getConnectionById(connection: string) {
	const { connections } = useConfigStore.getState();

	return connections.find((con) => con.id === connection);
}
