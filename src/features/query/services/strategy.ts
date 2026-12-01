import { adapter } from "~/adapter";
import { DesktopAdapter } from "~/adapter/desktop";
import type { QueryTab } from "~/shared/types";
import { showErrorNotification } from "~/shared/util/text/helpers";
import { useConfigStore } from "~/shell/stores/config";

export interface SaveStrategy {
	read: (tab: QueryTab) => Result<string>;
	write: (connection: string, tab: QueryTab, query: string) => unknown;
}

// Strategy for saving and reading the query from the config store
const CONFIG_STRATEGY: SaveStrategy = {
	read: (tab) => tab.query,
	write: (connection, tab, query) => {
		useConfigStore.getState().updateQueryTab(connection, { id: tab.id, query });
	},
};

// Strategy for saving and reading the query from the file system
const FILE_STRATEGY: SaveStrategy = {
	read: async (tab) => {
		if (!(adapter instanceof DesktopAdapter)) {
			return "";
		}

		try {
			return await adapter.readQueryFile(tab);
		} catch (err: any) {
			adapter.warn("Query", err);

			showErrorNotification({
				title: "Failed to load query file",
				content: err,
			});

			return "";
		}
	},
	write: async (_connection, tab, query) => {
		if (!(adapter instanceof DesktopAdapter)) {
			return;
		}

		try {
			await adapter.writeQueryFile(tab, query);
		} catch (err: any) {
			adapter.warn("Query", err);

			showErrorNotification({
				title: "Failed to save query file",
				content: err,
			});

			return "";
		}
	},
};

/**
 * Read the query from its source
 */
export function readQuery(tab: QueryTab): Result<string> {
	return tab.type === "file" ? FILE_STRATEGY.read(tab) : CONFIG_STRATEGY.read(tab);
}

/**
 * Write a query to its destination
 */
export function writeQuery(connection: string, tab: QueryTab, query: string) {
	const strategy = tab.type === "file" ? FILE_STRATEGY : CONFIG_STRATEGY;
	strategy.write(connection, tab, query);
}
