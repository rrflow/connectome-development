import type { ConnectomeConfig } from "~/shell/config/model/config";
import type { Connection } from "~/shell/config/model/connection";
import { useConfigStore } from "~/shell/stores/config";

export interface ConfigBackupOptions {
	stripSensitive: boolean;
	/** The connections to include; none named means all of them. */
	connections: string[];
}

/** What belongs to this window or this version, and not to the person's configuration. */
const NOT_BACKED_UP = [
	"activeResource",
	"lastPromptedVersion",
] satisfies (keyof ConnectomeConfig)[];

/** The configuration as a file a person can keep or take to another machine. */
export function backupConfig({ stripSensitive, connections }: ConfigBackupOptions) {
	const config: Partial<ConnectomeConfig> = JSON.parse(JSON.stringify(useConfigStore.getState()));
	for (const key of NOT_BACKED_UP) delete config[key];

	const wanted = ({ id }: Connection) => connections.length === 0 || connections.includes(id);
	config.connections = config.connections?.filter(wanted).map((connection) => {
		// A tab that is a file is on this machine only.
		const queries = connection.queries.filter((query) => query.type === "config");
		const kept = { ...connection, queries };
		if (stripSensitive) delete kept.controlToken;
		return kept;
	});
	return JSON.stringify({ timestamp: new Date(), config });
}
