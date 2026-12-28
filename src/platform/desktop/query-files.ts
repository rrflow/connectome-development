import { invoke } from "@tauri-apps/api/core";
import type { QueryTab } from "../../config/model/queries.ts";
import { useConfigStore } from "../../config/stores/config.ts";
import { raiseNotice } from "../../shared/notices.ts";

/**
 * Query tabs that are files on this computer. Such a tab keeps the file's path
 * as its query; the native process reads and writes only files a person opened.
 */
export const queryFiles = {
	/** Asks for a file, which then opens like one the system was asked to open. */
	choose: () => invoke<string>("open_query_file"),
	read: (tab: QueryTab) => invoke<string>("read_query_file", { path: tab.query }),
	write: (tab: QueryTab, content: string) =>
		invoke<void>("write_query_file", { path: tab.query, content }),
	/** Shows the file where it is kept. */
	reveal: (tab: QueryTab) =>
		invoke<void>("open_in_explorer", { path: tab.query }).catch((cause) =>
			raiseNotice({
				kind: "error",
				title: "The file cannot be shown",
				content: String(cause),
			}),
		),
	/** Takes back the permission for every file no tab holds any more. */
	prune() {
		const tabs = useConfigStore.getState().connections.flatMap(({ queries }) => queries);
		const paths = tabs.filter(({ type }) => type === "file").map(({ query }) => query);
		return invoke<void>("prune_allowed_files", { paths });
	},
};
