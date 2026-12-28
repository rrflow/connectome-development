import type { QueryTab } from "~/config/model/queries";
import { useConfigStore } from "~/config/stores/config";
import { adapter, desktop } from "~/platform/current-adapter";
import type { queryFiles } from "~/platform/desktop/query-files";
import { showError } from "~/ui/notices/Notify";

/** Runs one read or write of a query's file, and says what went wrong with it. */
async function withFile<T>(
	doing: string,
	work: (files: typeof queryFiles) => Promise<T>,
): Promise<T | undefined> {
	// A browser has no file tabs of its own; one can only come from a shared configuration.
	if (!desktop) return undefined;
	try {
		return await work(desktop.queryFiles);
	} catch (error) {
		const content = error instanceof Error ? error.message : String(error);
		adapter.warn("Query", content);
		showError({ title: `Failed to ${doing} query file`, content });
		return undefined;
	}
}

/**
 * A tab's script, from where the tab keeps it: the saved settings, or a file it
 * names. Undefined when the file could not be read, which is not an empty file.
 */
export async function readQuery(tab: QueryTab): Promise<string | undefined> {
	if (tab.type === "config") return tab.query;
	return withFile("load", (files) => files.read(tab));
}

export async function writeQuery(connection: string, tab: QueryTab, query: string): Promise<void> {
	if (tab.type === "config") {
		useConfigStore.getState().updateQueryTab(connection, { id: tab.id, query });
	} else {
		await withFile("save", (files) => files.write(tab, query));
	}
}
