import { isEqual } from "radash";
import type { ConnectomeConfig } from "~/shell/config/model/config";
import { type ConfigStore, useConfigStore } from "~/shell/stores/config";

export type Category = keyof ConnectomeConfig["settings"];
export type Settings<C extends Category> = ConnectomeConfig["settings"][C];

/** A setting as it is now, for code that runs outside a component. */
export function getSetting<C extends Category, K extends keyof Settings<C>>(category: C, key: K) {
	return useConfigStore.getState().settings[category][key];
}

/**
 * Follows one part of the configuration outside a component: `then` hears it
 * as it is now, and again each time it changes. Returns what stops it.
 */
export function followConfig<T>(select: (config: ConfigStore) => T, then: (value: T) => void) {
	then(select(useConfigStore.getState()));
	return useConfigStore.subscribe((state, before) => {
		const value = select(state);
		if (!isEqual(value, select(before))) then(value);
	});
}

export function getConnectionById(id: string) {
	return useConfigStore.getState().connections.find((connection) => connection.id === id);
}
