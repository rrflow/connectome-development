import { useRouter } from "@tanstack/react-router";
import { invoke } from "@tauri-apps/api/core";
import { dash } from "radash";
import { useMemo } from "react";
import { adapter, isDesktop } from "~/adapter";
import type { DesktopAdapter } from "~/adapter/desktop";
import { projectAreas } from "~/app/router/project-menu";
import { useAbsoluteLocation, useConnectionNavigator } from "~/hooks/app/routing";
import { useConnectionList } from "~/hooks/connection/connection";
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
import {
	FlagSetController,
	type PreferenceController,
	useComputedPreferences,
} from "~/shared/util/config/preferences";
import { projectOfPath } from "~/shared/util/connection/connection";
import { optional } from "~/shared/util/text/helpers";
import { useConfigStore } from "~/shell/stores/config";
import { useDatabaseStore } from "~/stores/database";
import { intent, launch } from "./actions";
import { docsCommands, projectCommands } from "./project-commands";
import { useProjectTables } from "./project-tables";
import { queryCommands } from "./query-commands";
import type { CommandCategory } from "./types";

/** Create an insertion command */
const insert = (content: string) => ({ type: "insert", content }) as const;

/** Create a navigation command */
const navigate = (path: string) => ({ type: "navigate", path }) as const;

/** Create a new preference command */
const preference = (controller: PreferenceController) =>
	({ type: "preference", controller }) as const;

/**
 * Compute available commands based on the current state
 */
export function useInternalCommandBuilder(): CommandCategory[] {
	const { resetOnboardings } = useConfigStore.getState();

	const connections = useConnectionList();
	const commandHistory = useConfigStore((state) => state.commandHistory);
	const isServing = useDatabaseStore((state) => state.isServing);
	const navigateConnection = useConnectionNavigator();

	const [path, go] = useAbsoluteLocation();
	const project = projectOfPath(path);
	const tables = useProjectTables(project ?? undefined);
	const router = useRouter();
	const areas = useMemo(() => projectAreas(Object.values(router.routesById)), [router]);

	const original = useComputedPreferences();
	const preferences = useMemo(() => {
		return original.flatMap(({ name, preferences }) =>
			preferences.map((pref) => ({ ...pref, name: `${name} > ${pref.name}` })),
		);
	}, [original]);

	return useMemo(() => {
		const categories: CommandCategory[] = [];

		const isQuery = path.startsWith(`/runtime/${project}/workbench/query`);

		categories.push(
			{
				name: "History",
				visibility: "unsearched",
				commands: commandHistory.map((entry, i) => ({
					id: `history-${i}`,
					name: entry,
					icon: iconSearch,
					action: insert(entry),
				})),
			},
			{
				name: "Connections",
				commands: [
					...connections.map((connection) => ({
						id: `connect-${connection.id}`,
						name: `Connect to ${connection.name}`,
						icon: iconServer,
						binding: true,
						action: launch(() => {
							navigateConnection(connection.id); // TODO Use open-connection intent
						}),
					})),
					{
						id: "new-connection",
						name: "Create new connection",
						icon: iconPlus,
						binding: true,
						action: navigate("/connections/create"),
					},
				],
			},
		);

		if (project) categories.push(projectCommands(project, tables, areas));
		if (project) categories.push(docsCommands(project, go));

		if (isDesktop) {
			categories.push({
				name: "Serving",
				commands: [
					{
						id: "toggle-serving",
						name: `${isServing ? "Stop" : "Start"} database serving`,
						icon: isServing ? iconStop : iconPlay,
						binding: true,
						action: intent("toggle-serving"),
					},
					{
						id: "open-serving-console",
						name: "Open serving console",
						icon: iconConsole,
						binding: true,
						action: intent("open-serving-console"),
					},
				],
			});

			categories.push({
				name: "Window",
				commands: [
					{
						id: "new-window",
						name: "Open a new window",
						icon: iconPlus,
						binding: ["mod", "shift", "n"],
						action: launch(() => {
							invoke("new_window");
						}),
					},
				],
			});
		}

		categories.push(
			{
				name: "Settings",
				commands: [
					...optional(
						isDesktop && [
							{
								id: "inc-win-scale",
								name: "Increase interface zoom",
								icon: iconMagnifyPlus,
								binding: ["mod", "equal"],
								action: intent("increase-window-scale"),
							},
							{
								id: "dec-win-scale",
								name: "Decrease interface zoom",
								icon: iconMagnifyMinus,
								binding: ["mod", "minus"],
								action: intent("decrease-window-scale"),
							},
							{
								id: "toggle-win-pinned",
								name: "Toggle window always on top",
								icon: iconPin,
								binding: ["F10"],
								action: intent("toggle-pinned"),
							},
						],
					),
					{
						id: "inc-edit-scale",
						name: "Increase editor zoom",
						icon: iconTextBoxPlus,
						binding: ["mod", "shift", "equal"],
						action: intent("increase-editor-scale"),
					},
					{
						id: "dec-edit-scale",
						name: "Decrease editor zoom",
						icon: iconTextBoxMinus,
						binding: ["mod", "shift", "minus"],
						action: intent("decrease-editor-scale"),
					},
					{
						id: "open-preferences",
						name: "Manage Preferences",
						icon: iconTune,
						action: intent("open-settings", { tab: "preferences" }),
					},
					{
						id: "open-keybindings",
						name: "Configure Keybindings",
						icon: iconCommand,
						action: intent("open-settings", { tab: "keybindings" }),
					},
					{
						id: "open-templates",
						name: "Manage Templates",
						icon: iconServer,
						action: intent("open-settings", { tab: "templates" }),
					},
					...optional(
						isDesktop && {
							id: "open-serving",
							name: "Manage Database Serving",
							icon: iconPlay,
							action: intent("open-settings", {
								tab: "serving",
							}),
						},
					),
					{
						id: "open-manage-data",
						name: "Manage Data",
						icon: iconTransfer,
						action: intent("open-settings", { tab: "manage-data" }),
					},
					{
						id: "open-feature-flags",
						name: "Manage Feature Flags",
						icon: iconFlag,
						action: intent("open-settings", { tab: "feature-flags" }),
					},
					{
						id: "open-licenses",
						name: "View OSS Licenses",
						icon: iconBalance,
						action: intent("open-settings", { tab: "licenses" }),
						aliases: ["Manage OSS Licenses"],
					},
					{
						id: "open-about",
						name: "View About",
						icon: iconHelp,
						action: intent("open-settings", { tab: "about" }),
					},
				],
			},
			{
				name: "Tools",
				commands: [
					{
						id: "open-highlight-tool",
						name: "Copy highlighted code",
						aliases: ["Highlight tool", "Copy code as HTML"],
						icon: iconCopy,
						action: intent("open-highlight-tool"),
					},
				],
			},
			{
				name: "Preferences",
				visibility: "searched",
				commands: preferences.map((pref) => ({
					id: `pref-${dash(pref.name.toLowerCase())}`,
					name: pref.name,
					icon: iconWrench,
					unlisted: pref.controller instanceof FlagSetController,
					action: preference(pref.controller),
				})),
			},
			{
				name: "Navigation",
				commands: [
					{
						id: "open-overview",
						name: "Go to overview",
						icon: iconDatabase,
						action: navigate("/overview"),
					},
					{
						id: "open-search",
						name: "Open Connectome Search",
						icon: iconSearch,
						binding: ["mod", "k"],
						unlisted: true,
						action: intent("open-command-palette"),
					},
					{
						id: "open-connections",
						name: "Open connection list",
						aliases: ["connections"],
						icon: iconServer,
						binding: ["mod", "l"],
						action: intent("open-connections"),
					},
					{
						id: "open-settings",
						name: "Open Settings",
						icon: iconCog,
						binding: ["mod", ","],
						action: intent("open-settings"),
					},
					...optional(
						isDesktop && {
							id: "check-updates",
							name: "Check for updates",
							icon: iconDownload,
							action: launch(() => {
								(adapter as DesktopAdapter).checkForUpdates(true);
							}),
						},
					),
				],
			},
			{
				name: "Developer",
				commands: [
					{
						id: "reload-win",
						name: "Reload window",
						icon: iconRefresh,
						action: launch(() => {
							location.reload();
						}),
					},
					{
						id: "reset-tours",
						name: "Reset guides",
						icon: iconRoutes,
						action: launch(resetOnboardings),
					},
					...optional(
						isDesktop && {
							id: "toggle-dev-tools",
							name: "Toggle developer tools",
							icon: iconWrench,
							action: launch(() => {
								(adapter as DesktopAdapter).toggleDevTools();
							}),
						},
					),
				],
			},
		);

		// The Query view belongs to the open project; its commands work there.
		if (project) categories.push(queryCommands(isQuery, isDesktop));

		return categories;
	}, [
		path,
		project,
		tables,
		areas,
		connections,
		commandHistory,
		isServing,
		preferences,
		resetOnboardings,
	]);
}
