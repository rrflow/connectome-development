import { type } from "arktype";
import { createBaseConnection } from "../../config/defaults.ts";
import type { ConnectomeConfig } from "../../config/model/config.ts";
import { Endpoint } from "../../config/model/connection.ts";
import { raiseNotice } from "../../shared/notices.ts";
import { BrowserAdapter } from "./browser";

/** The file served beside a hosted Connectome. */
const INSTANCE_CONFIG = "instance.json";

/**
 * The connections it offers. A hosted page has no native process, so these show
 * the engine's handshake, catalogue and API reference; signing in needs the
 * desktop app.
 */
const InstanceConfig = type({
	"connections?": type({
		id: "string",
		name: "string",
		"endpoint?": Endpoint,
		"runtimeInstance?": "string",
		"labels?": "string[]",
	}).array(),
});

type Offer = NonNullable<typeof InstanceConfig.infer.connections>[number];

/** The connections the container's own file offers, if it has such a file. */
async function offered(): Promise<Offer[] | null> {
	const answer = await fetch(`/${INSTANCE_CONFIG}`).catch(() => null);
	const written: unknown = await answer?.json().catch(() => null);
	if (!written) return null;
	const { connections = [] } = InstanceConfig.assert(written);
	const ids = connections.map(({ id }) => id);
	const repeated = ids.find((id, index) => ids.indexOf(id) !== index);
	if (repeated) throw new Error(`Two connections have the id "${repeated}"`);
	return connections;
}

/** Puts the offered connections among a person's own, and takes out those no longer offered. */
function withOffered(config: ConnectomeConfig, connections: Offer[]) {
	const ids = new Set(connections.map(({ id }) => id));
	const kept = config.connections.filter(({ id, instance }) => !instance || ids.has(id));
	for (const offer of connections) {
		let connection = kept.find(({ id }) => id === offer.id);
		if (!connection) {
			connection = { ...createBaseConnection(config.settings), id: offer.id };
			kept.push(connection);
		}
		connection.name = offer.name;
		connection.instance = true;
		connection.runtimeInstance = offer.runtimeInstance;
		connection.labels = offer.labels && [...offer.labels];
		if (offer.endpoint) connection.endpoint = { ...offer.endpoint };
	}
	return { ...config, connections: kept };
}

/** Connectome as the page of a container, which can offer connections of its own. */
export class ContainerAdapter extends BrowserAdapter {
	async processConfig(config: ConnectomeConfig) {
		try {
			const offer = await offered();
			return offer ? withOffered(config, offer) : config;
		} catch (cause) {
			const reason = cause instanceof Error ? cause.message : String(cause);
			raiseNotice({
				kind: "error",
				title: "This container's connections could not be read",
				content: new Error(`${INSTANCE_CONFIG}: ${reason}`, { cause }),
			});
			return config;
		}
	}
}
