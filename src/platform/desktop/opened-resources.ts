import { invoke } from "@tauri-apps/api/core";
import { projectOfPath } from "~/app/router/project-path";
import { showError, showInfo } from "~/shared/ui/notices/notify";
import { getConnectionById } from "~/shell/config/read";
import { NavigateViewEvent } from "~/shell/intents/events";
import { handleIntentRequest } from "~/shell/intents/intents";
import { useConfigStore } from "~/shell/stores/config";

/** What the system asked Connectome to open: a query file, or a `connectome://` link. */
type Opened =
	| { kind: "file"; name: string; path: string }
	/** A file that cannot be opened, and why. */
	| { kind: "refused"; name: string; reason: string }
	| { kind: "link"; host: string; path: string; params: string };

type OpenedFile = Extract<Opened, { kind: "file" }>;
type OpenedLink = Extract<Opened, { kind: "link" }>;

/** Opens a query file in a tab of the open project. False when no project is open. */
function openFile({ name, path }: OpenedFile): boolean {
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

/** Opens everything the system asked for since the last time, each once. */
export async function openRequestedResources() {
	let withoutProject = false;
	for (const opened of await invoke<Opened[]>("take_opened_resources")) {
		if (opened.kind === "link") openLink(opened);
		else if (opened.kind === "file") withoutProject = !openFile(opened) || withoutProject;
		else {
			const title = `"${opened.name}" was not opened`;
			showError({ title, content: opened.reason });
		}
	}
	if (withoutProject) {
		showInfo({
			title: "Open a project first",
			subtitle: "A query file opens in a project. Open one, then open the file again.",
		});
	}
}
