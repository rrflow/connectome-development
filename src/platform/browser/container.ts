import * as v from "valibot";
import { INSTANCE_CONFIG } from "~/shared/config/constants";
import { type InstanceConfig, InstanceConfigSchema } from "~/shared/config/schemas";
import type { ConnectomeConfig } from "~/shared/types";
import { showError } from "~/shared/ui/notices/notify";
import { createBaseConnection } from "~/shell/config/defaults";
import { BrowserAdapter } from "./browser";

/** The connections the container's own file offers, if it has such a file. */
async function offered(): Promise<InstanceConfig | null> {
	const answer = await fetch(`/${INSTANCE_CONFIG}`).catch(() => null);
	const written: unknown = await answer?.json().catch(() => null);
	if (!written) return null;
	const config = v.parse(InstanceConfigSchema, written);
	const ids = config.connections.map(({ id }) => id);
	const repeated = ids.find((id, index) => ids.indexOf(id) !== index);
	if (repeated) throw new Error(`Two connections have the id "${repeated}"`);
	return config;
}

/** Puts the offered connections among a person's own, and takes out those no longer offered. */
function withOffered(config: ConnectomeConfig, { connections }: InstanceConfig) {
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
			showError({
				title: "This container's connections could not be read",
				content: new Error(`${INSTANCE_CONFIG}: ${reason}`, { cause }),
			});
			return config;
		}
	}
}
