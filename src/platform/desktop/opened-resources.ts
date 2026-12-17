import { invoke } from "@tauri-apps/api/core";
import { projectOfPath } from "~/app/router/project-path";
import { showError, showInfo } from "~/shared/ui/notices/notify";
import { getConnectionById } from "~/shell/config/read";
import { NavigateViewEvent } from "~/shell/intents/events";
import { handleIntentRequest } from "~/shell/intents/intents";
import { useConfigStore } from "~/shell/stores/config";

interface OpenedFile {
	/** False when the file is larger than a query file may be. */
	success: boolean;
	name: string;
	path: string;
}

interface OpenedLink {
	host: string;
	path: string;
	params: string;
}

/** What the system asked Connectome to open: a query file, or a `connectome://` link. */
interface OpenedResource {
	File?: OpenedFile;
	Link?: OpenedLink;
}

/** Opens a query file in a tab of the open project. False when no project is open. */
function openFile({ success, name, path }: OpenedFile): boolean {
	if (!success) {
		showError({ title: `"${name}" was not opened`, content: "The file is too large." });
		return true;
	}
	const project = projectOfPath(location.pathname);
	const connection = project ? getConnectionById(project) : undefined;
	if (!connection) return false;

	const { addQueryTab, setActiveQueryTab } = useConfigStore.getState();
	const open = connection.queries.find((tab) => tab.type === "file" && tab.query === path);
	if (open) setActiveQueryTab(connection.id, open.id);
	else addQueryTab(connection.id, { type: "file", name, query: path });
	NavigateViewEvent.dispatch("query/editor");
	return true;
}

function openLink({ host, path, params }: OpenedLink) {
	if (host) NavigateViewEvent.dispatch([host, path].filter(Boolean).join("/"));
	const intent = new URLSearchParams(params).get("intent");
	// After the view it names has been opened.
	if (intent) setTimeout(() => handleIntentRequest(intent));
}

/**
 * Opens everything the system asked for since the last time. Each is asked for
 * once, so a file that could not be opened is not reported again with the next.
 */
export async function openRequestedResources() {
	const resources = await invoke<OpenedResource[]>("get_opened_resources");
	if (resources.length === 0) return;
	await invoke("clear_opened_resources");

	const unopened = resources.filter(({ File: file, Link: link }) => {
		if (link) openLink(link);
		return file ? !openFile(file) : false;
	});
	if (unopened.length > 0) {
		showInfo({
			title: "Open a project first",
			subtitle: "A query file opens in a project. Open one, then open the file again.",
		});
	}
}
