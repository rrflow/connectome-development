import type { FeatureFlag, FeatureFlagOption } from "@theopensource-company/feature-flags";
import { create } from "zustand";
import { immer } from "zustand/middleware/immer";
import { uniqueName } from "~/shared/lib/text";
import { newId } from "~/shared/lib/values";
import { createBaseQuery } from "~/shell/config/defaults";
import type { schema } from "~/shell/config/feature-flags";
import type { ConnectomeConfig } from "~/shell/config/model/config";
import { createBaseConfig } from "~/shell/config/model/config";
import type { Connection } from "~/shell/config/model/connection";
import type { HistoryQuery, QueryTab, QueryType, SavedQuery } from "~/shell/config/model/queries";
import type { Category, Settings } from "~/shell/config/read";

/** How many of a project's latest queries its history keeps. */
const MAX_HISTORY_SIZE = 50;
/** How many earlier searches the command palette offers. */
const REMEMBERED_COMMANDS = 3;

/** Changes to the one with this id. */
type PartialId<T extends { id: string }> = Pick<T, "id"> & Partial<T>;

interface NewQueryTab {
	type: QueryType;
	query?: string;
	name?: string;
	variables?: string;
}

interface ConnectionActions {
	addConnection: (connection: Connection) => void;
	removeConnection: (connection: string) => void;
	updateConnection: (connection: PartialId<Connection>) => void;
	setConnections: (connections: Connection[]) => void;
	toggleTablePin: (connection: string, table: string) => void;
}

interface QueryActions {
	addQueryTab: (connection: string, options: NewQueryTab) => void;
	removeQueryTab: (connection: string, tab: string) => void;
	updateQueryTab: (connection: string, tab: PartialId<QueryTab>) => void;
	setActiveQueryTab: (connection: string, tab: string) => void;
	addHistoryEntry: (connection: string, entry: HistoryQuery) => void;
	removeHistoryEntry: (connection: string, entry: string) => void;
	saveQuery: (query: SavedQuery) => void;
	removeSavedQuery: (query: string) => void;
}

interface PreferenceActions {
	applyPreference: <T>(updater: (state: ConfigStore, value: T) => void, value: T) => void;
	updateSettings: <C extends Category>(category: C, settings: Partial<Settings<C>>) => void;
	setFeatureFlag: <T extends FeatureFlag<typeof schema>>(
		key: T,
		value: FeatureFlagOption<typeof schema, T>,
	) => void;
	setKeybinding: (command: string, binding: string[]) => void;
	removeKeybinding: (command: string) => void;
}

interface WindowActions {
	setActiveResource: (resource: string) => void;
	setLastPromptedVersion: (version: string) => void;
	pushCommand: (command: string) => void;
	setOpenDesignerPanels: (panels: ConnectomeConfig["openDesignerPanels"]) => void;
}

/** The saved configuration and every change that is made to it. */
export type ConfigStore = ConnectomeConfig &
	ConnectionActions &
	QueryActions &
	PreferenceActions &
	WindowActions;

/** Puts `item` in place of the one with its id, or after the others. */
function put<T extends { id: string }>(list: T[], item: T) {
	const at = list.findIndex(({ id }) => id === item.id);
	if (at < 0) list.push(item);
	else list[at] = item;
}

const without = <T extends { id: string }>(list: T[], id: string) =>
	list.filter((item) => item.id !== id);

export const useConfigStore = create<ConfigStore>()(
	immer((set) => {
		/** Changes one connection; one that is gone is left gone. */
		const change = (id: string, edit: (connection: Connection, state: ConfigStore) => void) =>
			set((state) => {
				const connection = state.connections.find((entry) => entry.id === id);
				if (connection) edit(connection, state);
			});

		const connections: ConnectionActions = {
			addConnection: (connection) =>
				set((state) => {
					state.connections.push(connection);
				}),
			removeConnection: (id) =>
				set((state) => {
					state.connections = without(state.connections, id);
				}),
			updateConnection: (changes) =>
				change(changes.id, (connection) => {
					Object.assign(connection, changes);
				}),
			setConnections: (connections) => set({ connections }),
			toggleTablePin: (id, table) =>
				change(id, (connection) => {
					const pinned = connection.pinnedTables;
					connection.pinnedTables = pinned.includes(table)
						? pinned.filter((name) => name !== table)
						: [...pinned, table];
				}),
		};

		const queries: QueryActions = {
			addQueryTab: (id, { type, query = "", variables = "{}", name = "New query" }) =>
				change(id, (connection, state) => {
					const taken = connection.queries.map((tab) => tab.name ?? "");
					const tab: QueryTab = {
						...createBaseQuery(state.settings, type),
						id: newId(),
						name: uniqueName(name || "New query", taken),
						query,
						variables: variables || "{}",
					};
					connection.queries.push(tab);
					connection.activeQuery = tab.id;
				}),
			removeQueryTab: (id, tab) =>
				change(id, (connection) => {
					const at = connection.queries.findIndex((query) => query.id === tab);
					if (at < 0) return;
					connection.queries.splice(at, 1);
					// The tab after it takes its place, or the one before the last.
					if (connection.activeQuery === tab) {
						const next = connection.queries[at] ?? connection.queries[at - 1];
						connection.activeQuery = next?.id;
					}
				}),
			updateQueryTab: (id, changes) =>
				change(id, (connection) => {
					const tab = connection.queries.find((query) => query.id === changes.id);
					if (tab) Object.assign(tab, changes);
				}),
			setActiveQueryTab: (id, tab) =>
				change(id, (connection) => {
					connection.activeQuery = tab;
				}),
			addHistoryEntry: (id, entry) =>
				change(id, (connection) => {
					connection.queryHistory = [...connection.queryHistory, entry].slice(
						-MAX_HISTORY_SIZE,
					);
				}),
			removeHistoryEntry: (id, entry) =>
				change(id, (connection) => {
					connection.queryHistory = without(connection.queryHistory, entry);
				}),
			saveQuery: (query) =>
				set((state) => {
					put(state.savedQueries, query);
				}),
			removeSavedQuery: (id) =>
				set((state) => {
					state.savedQueries = without(state.savedQueries, id);
				}),
		};

		const preferences: PreferenceActions = {
			applyPreference: (updater, value) =>
				set((state) => {
					updater(state, value);
				}),
			updateSettings: (category, settings) =>
				set((state) => {
					Object.assign(state.settings[category], settings);
				}),
			setFeatureFlag: (key, value) =>
				set((state) => {
					Object.assign(state.featureFlags, { [key]: value });
				}),
			setKeybinding: (command, binding) =>
				set((state) => {
					state.keybindings[command] = binding;
				}),
			removeKeybinding: (command) =>
				set((state) => {
					delete state.keybindings[command];
				}),
		};

		const window: WindowActions = {
			setActiveResource: (activeResource) => set({ activeResource }),
			setLastPromptedVersion: (lastPromptedVersion) => set({ lastPromptedVersion }),
			pushCommand: (command) =>
				set((state) => {
					const earlier = state.commandHistory.filter((entry) => entry !== command);
					state.commandHistory = [command, ...earlier].slice(0, REMEMBERED_COMMANDS);
				}),
			setOpenDesignerPanels: (openDesignerPanels) => set({ openDesignerPanels }),
		};

		return {
			...createBaseConfig(),
			...connections,
			...queries,
			...preferences,
			...window,
		};
	}),
);
