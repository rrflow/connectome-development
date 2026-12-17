import { invoke } from "@tauri-apps/api/core";
import { desktop } from "~/platform";
import {
	iconBalance,
	iconCog,
	iconCommand,
	iconConsole,
	iconCopy,
	iconDatabase,
	iconDownload,
	iconFlag,
	iconHelp,
	iconMagnifyMinus,
	iconMagnifyPlus,
	iconPin,
	iconPlay,
	iconPlus,
	iconRefresh,
	iconRoutes,
	iconSearch,
	iconServer,
	iconStop,
	iconTextBoxMinus,
	iconTextBoxPlus,
	iconTransfer,
	iconTune,
	iconWrench,
} from "~/shared/assets/icons";
import { showError } from "~/shared/ui/notices/notify";
import { useConfigStore } from "~/shell/stores/config";
import { ask, type Command, type CommandCategory, goTo, run } from "../model";

/** Commands only a window of its own has. */
const inWindow = (commands: Command[]): Command[] => (desktop ? commands : []);

const settingsTab = (id: string, name: string, icon: string, tab: string): Command => ({
	id,
	name,
	icon,
	action: ask("open-settings", { tab }),
});

const ZOOM: Command[] = [
	...inWindow([
		{
			id: "inc-win-scale",
			name: "Increase interface zoom",
			icon: iconMagnifyPlus,
			binding: ["mod", "equal"],
			action: ask("increase-window-scale"),
		},
		{
			id: "dec-win-scale",
			name: "Decrease interface zoom",
			icon: iconMagnifyMinus,
			binding: ["mod", "minus"],
			action: ask("decrease-window-scale"),
		},
		{
			id: "toggle-win-pinned",
			name: "Toggle window always on top",
			icon: iconPin,
			binding: ["F10"],
			action: ask("toggle-pinned"),
		},
	]),
	{
		id: "inc-edit-scale",
		name: "Increase editor zoom",
		icon: iconTextBoxPlus,
		binding: ["mod", "shift", "equal"],
		action: ask("increase-editor-scale"),
	},
	{
		id: "dec-edit-scale",
		name: "Decrease editor zoom",
		icon: iconTextBoxMinus,
		binding: ["mod", "shift", "minus"],
		action: ask("decrease-editor-scale"),
	},
];

/** Running the local engine, where there is a native process to do it. */
export const servingCommands = (serving: boolean): CommandCategory => ({
	name: "Serving",
	commands: inWindow([
		{
			id: "toggle-serving",
			name: `${serving ? "Stop" : "Start"} database serving`,
			icon: serving ? iconStop : iconPlay,
			binding: true,
			action: ask("toggle-serving"),
		},
		{
			id: "open-scratch",
			name: "Open a scratch project",
			icon: iconPlay,
			binding: true,
			action: ask("open-scratch"),
		},
		{
			id: "open-serving-console",
			name: "Open serving console",
			icon: iconConsole,
			binding: true,
			action: ask("open-serving-console"),
		},
	]),
});

const openWindow = () =>
	invoke("new_window").catch((cause) =>
		showError({ title: "A new window could not be opened", content: String(cause) }),
	);

export const WINDOW: CommandCategory = {
	name: "Window",
	commands: inWindow([
		{
			id: "new-window",
			name: "Open a new window",
			icon: iconPlus,
			binding: ["mod", "shift", "n"],
			action: run(openWindow),
		},
	]),
};

export const SETTINGS: CommandCategory = {
	name: "Settings",
	commands: [
		...ZOOM,
		settingsTab("open-preferences", "Manage Preferences", iconTune, "preferences"),
		settingsTab("open-keybindings", "Configure Keybindings", iconCommand, "keybindings"),
		settingsTab("open-templates", "Manage Templates", iconServer, "templates"),
		...inWindow([settingsTab("open-serving", "Manage Database Serving", iconPlay, "serving")]),
		settingsTab("open-manage-data", "Manage Data", iconTransfer, "manage-data"),
		settingsTab("open-feature-flags", "Manage Feature Flags", iconFlag, "feature-flags"),
		{
			...settingsTab("open-licenses", "View OSS Licenses", iconBalance, "licenses"),
			aliases: ["Manage OSS Licenses"],
		},
		settingsTab("open-about", "View About", iconHelp, "about"),
	],
};

export const TOOLS: CommandCategory = {
	name: "Tools",
	commands: [
		{
			id: "open-highlight-tool",
			name: "Copy highlighted code",
			aliases: ["Highlight tool", "Copy code as HTML"],
			icon: iconCopy,
			action: ask("open-highlight-tool"),
		},
	],
};

export const NAVIGATION: CommandCategory = {
	name: "Navigation",
	commands: [
		{
			id: "open-overview",
			name: "Go to overview",
			icon: iconDatabase,
			action: goTo("/overview"),
		},
		{
			id: "open-search",
			name: "Open Connectome Search",
			icon: iconSearch,
			binding: ["mod", "k"],
			unlisted: true,
			action: ask("open-command-palette"),
		},
		{
			id: "open-connections",
			name: "Open connection list",
			aliases: ["connections"],
			icon: iconServer,
			binding: ["mod", "l"],
			action: ask("open-connections"),
		},
		{
			id: "open-settings",
			name: "Open Settings",
			icon: iconCog,
			binding: ["mod", ","],
			action: ask("open-settings"),
		},
		...inWindow([
			{
				id: "check-updates",
				name: "Check for updates",
				icon: iconDownload,
				action: run(() => void desktop?.checkForUpdates(true)),
			},
		]),
	],
};

export const DEVELOPER: CommandCategory = {
	name: "Developer",
	commands: [
		{
			id: "reload-win",
			name: "Reload window",
			icon: iconRefresh,
			action: run(() => location.reload()),
		},
		...inWindow([
			{
				id: "toggle-dev-tools",
				name: "Toggle developer tools",
				icon: iconWrench,
				action: run(() => void desktop?.toggleDevTools()),
			},
		]),
	],
};
