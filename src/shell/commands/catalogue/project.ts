import { useConfigStore } from "../../../config/stores/config.ts";
import type { ProjectArea } from "../../../navigation/project-menu.ts";
import { EXAMPLE_LANGUAGES } from "../../../rrflow/languages.ts";
import {
	iconBook,
	iconDownload,
	iconModel,
	iconRefresh,
	iconTable,
	iconTransfer,
	iconUpload,
} from "../../../shared/assets/icons.ts";
import { ask, type Command, type CommandCategory, goTo, run } from "../model";

/** Parts of the open project that are more than one of its views, or a tab inside one. */
const places = (at: (view: string) => string): Command[] => [
	{
		id: "open-tables",
		name: "Explore table records",
		icon: iconTable,
		action: goTo(at("knowledge/tables")),
	},
	{
		id: "open-schema-diagram",
		name: "Open schema diagram",
		icon: iconModel,
		action: goTo(at("knowledge/models?tab=diagram")),
	},
	{
		id: "open-table-designer",
		name: "Design tables",
		aliases: ["New table", "Create table", "Drop table"],
		icon: iconModel,
		action: goTo(at("knowledge/models?tab=design")),
	},
	{
		id: "open-import-rows",
		name: "Import rows from a file",
		aliases: ["Import CSV", "Import JSON"],
		icon: iconUpload,
		action: goTo(at("knowledge/models?tab=import")),
	},
	{
		id: "open-database-file",
		name: "Save or restore the database as a file",
		aliases: ["Export database", "Import database", "Dump database"],
		icon: iconDownload,
		action: goTo(at("knowledge/models?tab=file")),
	},
	{
		id: "open-backups",
		name: "Back up or restore the instance",
		aliases: ["Backups", "Restore"],
		icon: iconTransfer,
		action: goTo(at("system/backups")),
	},
	{
		id: "open-call-log",
		name: "View the calls this window made",
		aliases: ["Connection diagnostics", "Diagnostics", "Call log", "Request timings"],
		icon: iconTransfer,
		action: goTo(at("activity/calls")),
	},
];

const ENGINE: Command[] = [
	{
		id: "reconnect-engine",
		name: "Reconnect to the engine",
		aliases: ["Reconnect", "Retry connection"],
		icon: iconRefresh,
		action: ask("reconnect-engine"),
	},
	{
		id: "refresh-schema",
		name: "Read the schema again",
		aliases: ["Sync schema", "Refresh schema", "Reload tables"],
		icon: iconRefresh,
		action: ask("refresh-schema"),
	},
];

/** Every view of the route tree, each of which may be given keys in Settings. */
const views = (areas: ProjectArea[], at: (view: string) => string): Command[] =>
	areas.flatMap((area) =>
		area.tabs.map((tab) => ({
			id: `open-view-${tab.path.replaceAll("/", "-")}`,
			name: `Open ${area.label}: ${tab.label}`,
			aliases: [tab.label, `${tab.label} view`],
			icon: tab.icon,
			binding: true,
			action: goTo(at(tab.path)),
		})),
	);

/** What can be opened and done in the open project. */
export function projectCommands(
	project: string,
	tables: string[],
	areas: ProjectArea[],
): CommandCategory {
	const at = (view: string) => `/runtime/${encodeURIComponent(project)}/${view}`;
	return {
		name: "Project",
		commands: [
			...places(at),
			...ENGINE,
			...tables.map(
				(table): Command => ({
					id: `explore-table-${table}`,
					name: `Explore table ${table}`,
					icon: iconTable,
					action: ask("explore-table", { table }),
				}),
			),
			...views(areas, at),
		],
	};
}

/**
 * One command for each language RRFlow ships a client for: it opens the
 * project's API reference with its examples in that language, which the
 * reference and the table guide then keep showing.
 */
export function referenceCommands(project: string, open: (path: string) => void): CommandCategory {
	return {
		name: "API reference",
		commands: EXAMPLE_LANGUAGES.map(({ value, label }) => ({
			id: `docs-language-${value}`,
			name: `Show API examples in ${label}`,
			aliases: [`API reference ${label}`, `${label} examples`, `Docs in ${label}`],
			icon: iconBook,
			action: run(() => {
				useConfigStore.getState().updateSettings("behavior", { docsLanguage: value });
				open(`/runtime/${encodeURIComponent(project)}/system/api`);
			}),
		})),
	};
}
