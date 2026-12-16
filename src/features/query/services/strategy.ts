import { adapter } from "~/adapter";
import { DesktopAdapter } from "~/adapter/desktop";
import type { QueryTab } from "~/shared/types";
import { showErrorNotification } from "~/shared/util/text/helpers";
import { useConfigStore } from "~/shell/stores/config";

/** Runs one read or write of a query's file, and says what went wrong with it. */
async function withFile<T>(
	doing: string,
	work: (desktop: DesktopAdapter) => Promise<T>,
): Promise<T | undefined> {
	// A browser has no file tabs of its own; one can only come from a shared configuration.
	if (!(adapter instanceof DesktopAdapter)) return undefined;
	try {
		return await work(adapter);
	} catch (error) {
		const content = error instanceof Error ? error.message : String(error);
		adapter.warn("Query", content);
		showErrorNotification({ title: `Failed to ${doing} query file`, content });
		return undefined;
	}
}

/** A tab's script, from where the tab keeps it: the saved settings, or a file it names. */
export async function readQuery(tab: QueryTab): Promise<string> {
	if (tab.type === "config") return tab.query;
	return (await withFile("load", (desktop) => desktop.readQueryFile(tab))) ?? "";
}

export async function writeQuery(connection: string, tab: QueryTab, query: string): Promise<void> {
	if (tab.type === "config") {
		useConfigStore.getState().updateQueryTab(connection, { id: tab.id, query });
	} else {
		await withFile("save", (desktop) => desktop.writeQueryFile(tab, query));
	}
}
