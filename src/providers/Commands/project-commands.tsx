import type { ProjectArea } from "~/app/router/project-menu";
import {
	iconBook,
	iconDownload,
	iconModel,
	iconRefresh,
	iconTable,
	iconTransfer,
	iconUpload,
} from "~/shared/assets/icons";
import { EXAMPLE_LANGUAGES } from "~/shared/config/example-languages";
import { useConfigStore } from "~/shell/stores/config";
import { intent, launch } from "./actions";
import type { CommandCategory } from "./types";

/**
 * The open project's views that the palette reaches directly: its records,
 * the schema diagram, the table designer, file import, the database file,
 * backups, this window's call log, reconnecting to the engine, reading the schema again, each
 * table in the Explorer, and every view of the route tree as "Open <area>: <view>", each of
 * which takes a keyboard shortcut in Settings.
 */
export function projectCommands(
	project: string,
	tables: string[],
	areas: ProjectArea[],
): CommandCategory {
	const at = (view: string) =>
		({ type: "navigate", path: `/runtime/${project}/${view}` }) as const;
	return {
		name: "Project",
		commands: [
			{
				id: "open-tables",
				name: "Explore table records",
				icon: iconTable,
				action: at("knowledge/tables"),
			},
			{
				id: "open-schema-diagram",
				name: "Open schema diagram",
				icon: iconModel,
				action: at("knowledge/models?tab=diagram"),
			},
			{
				id: "open-table-designer",
				name: "Design tables",
				aliases: ["New table", "Create table", "Drop table"],
				icon: iconModel,
				action: at("knowledge/models?tab=design"),
			},
			{
				id: "open-import-rows",
				name: "Import rows from a file",
				aliases: ["Import CSV", "Import JSON"],
				icon: iconUpload,
				action: at("knowledge/models?tab=import"),
			},
			{
				id: "open-database-file",
				name: "Save or restore the database as a file",
				aliases: ["Export database", "Import database", "Dump database"],
				icon: iconDownload,
				action: at("knowledge/models?tab=file"),
			},
			{
				id: "open-backups",
				name: "Back up or restore the instance",
				aliases: ["Backups", "Restore"],
				icon: iconTransfer,
				action: at("system/backups"),
			},
			{
				id: "open-call-log",
				name: "View the calls this window made",
				aliases: ["Connection diagnostics", "Diagnostics", "Call log", "Request timings"],
				icon: iconTransfer,
				action: at("activity/calls"),
			},
			{
				id: "reconnect-engine",
				name: "Reconnect to the engine",
				aliases: ["Reconnect", "Retry connection"],
				icon: iconRefresh,
				action: intent("reconnect-engine"),
			},
			{
				id: "refresh-schema",
				name: "Read the schema again",
				aliases: ["Sync schema", "Refresh schema", "Reload tables"],
				icon: iconRefresh,
				action: intent("refresh-schema"),
			},
			...tables.map((table) => ({
				id: `explore-table-${table}`,
				name: `Explore table ${table}`,
				icon: iconTable,
				action: intent("explore-table", { table }),
			})),
			...viewCommands(areas, at),
		],
	};
}

/** One bindable command per view of the route tree, so every view has a shortcut. */
export function viewCommands(
	areas: ProjectArea[],
	at: (view: string) => { type: "navigate"; path: string },
) {
	return areas.flatMap((area) =>
		area.tabs.map((tab) => ({
			id: `open-view-${tab.path.replaceAll("/", "-")}`,
			name: `Open ${area.label}: ${tab.label}`,
			aliases: [tab.label, `${tab.label} view`],
			icon: tab.icon,
			binding: true as const,
			action: at(tab.path),
		})),
	);
}

/**
 * One command per language RRFlow ships a client for: it opens the project's
 * API reference with its examples in that language, which the reference and
 * the table guide then keep showing.
 */
export function docsCommands(project: string, go: (path: string) => void): CommandCategory {
	return {
		name: "API reference",
		commands: EXAMPLE_LANGUAGES.map(({ value, label }) => ({
			id: `docs-language-${value}`,
			name: `Show API examples in ${label}`,
			aliases: [`API reference ${label}`, `${label} examples`, `Docs in ${label}`],
			icon: iconBook,
			action: launch(() => {
				useConfigStore.getState().updateSettings("behavior", { docsLanguage: value });
				go(`/runtime/${project}/system/api`);
			}),
		})),
	};
}
