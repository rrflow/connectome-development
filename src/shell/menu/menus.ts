import { getCurrentWindow } from "@tauri-apps/api/window";
import { adapter } from "~/platform/current-adapter";

/**
 * The application's menus, said once. The title bar draws them on Windows and
 * Linux, and `native-menu.ts` hands the same list to macOS.
 */
export type MenuEntry =
	| { kind: "separator" }
	/** A registered command; it is disabled where that command does not exist. */
	| { kind: "command"; id: string; name: string }
	/** Something the operating system does itself, such as Copy. macOS only. */
	| { kind: "system"; item: SystemItem }
	| { kind: "action"; id: string; name: string; run: () => void };

export type SystemItem =
	| "Copy"
	| "Cut"
	| "Hide"
	| "HideOthers"
	| "Paste"
	| "Quit"
	| "Redo"
	| "SelectAll"
	| "ShowAll"
	| "Undo";

export interface ApplicationMenu {
	id: string;
	name: string;
	entries: MenuEntry[];
}

const SOURCE = "https://github.com/rrflow/connectome-development";

const separator: MenuEntry = { kind: "separator" };
const command = (id: string, name: string): MenuEntry => ({ kind: "command", id, name });
const system = (item: SystemItem): MenuEntry => ({ kind: "system", item });
const link = (id: string, name: string, url: string): MenuEntry => ({
	kind: "action",
	id,
	name,
	run: () => void adapter.openUrl(url),
});

const about = command("open-about", "About Connectome");
const settings = command("open-settings", "Settings");

const application: ApplicationMenu = {
	id: "connectome",
	name: "Connectome",
	entries: [
		about,
		separator,
		settings,
		separator,
		system("Hide"),
		system("HideOthers"),
		system("ShowAll"),
		separator,
		system("Quit"),
	],
};

const edit: ApplicationMenu = {
	id: "edit",
	name: "Edit",
	entries: [
		system("Undo"),
		system("Redo"),
		separator,
		system("Cut"),
		system("Copy"),
		system("Paste"),
		separator,
		system("SelectAll"),
	],
};

const file = (mac: boolean): ApplicationMenu => ({
	id: "file",
	name: "File",
	entries: [
		command("new-window", "New Window"),
		command("new-connection", "New Connection"),
		separator,
		command("open-query-file", "Open Query File"),
		separator,
		command("open-import-rows", "Import Rows from a File"),
		command("open-database-file", "Save or Restore the Database"),
		separator,
		command("open-search", "Open Command Palette"),
		command("open-connections", "Open Connection List"),
		// macOS keeps Settings and About in the application's own menu.
		...(mac ? [] : [separator, settings]),
		separator,
		{
			kind: "action",
			id: "close-window",
			name: "Close Window",
			run: () => void getCurrentWindow().close(),
		},
	],
});

const view: ApplicationMenu = {
	id: "view",
	name: "View",
	entries: [
		command("toggle-win-pinned", "Toggle Pinned"),
		separator,
		command("inc-win-scale", "Zoom In"),
		command("dec-win-scale", "Zoom Out"),
		separator,
		command("inc-edit-scale", "Zoom In Editors"),
		command("dec-edit-scale", "Zoom Out Editors"),
	],
};

const help = (mac: boolean): ApplicationMenu => ({
	id: "help",
	name: "Help",
	entries: [
		link("source", "RRFlow Source", SOURCE),
		separator,
		link("report-issue", "Report Issue", `${SOURCE}/issues/new/choose`),
		...(mac ? [] : [about]),
	],
});

export function applicationMenus(): ApplicationMenu[] {
	const mac = adapter.platform === "darwin";
	return mac ? [application, file(mac), edit, view, help(mac)] : [file(mac), view, help(mac)];
}
