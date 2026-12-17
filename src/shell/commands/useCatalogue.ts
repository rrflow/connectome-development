import { useRouter } from "@tanstack/react-router";
import { useMemo } from "react";
import { projectAreas } from "~/app/router/project-menu";
import { projectOfPath } from "~/app/router/project-path";
import { useConnectionNavigator } from "~/app/router/useConnectionNavigator";
import { useAbsoluteLocation } from "~/app/router/useLocation";
import { iconPlus, iconSearch, iconServer, iconWrench } from "~/shared/assets/icons";
import { slugify } from "~/shared/lib/text";
import { useConnectionList } from "~/shell/connections/connections";
import { usePreferences } from "~/shell/settings/preferences/usePreferences";
import { useConfigStore } from "~/shell/stores/config";
import { useDatabaseStore } from "~/stores/database";
import { projectCommands, referenceCommands } from "./catalogue/project";
import { queryCommands } from "./catalogue/query";
import {
	DEVELOPER,
	NAVIGATION,
	SETTINGS,
	servingCommands,
	TOOLS,
	WINDOW,
} from "./catalogue/window";
import { type CommandCategory, goTo, run } from "./model";
import { useProjectTables } from "./project-tables";

/** The earlier searches, offered again before a new one is typed. */
function useHistory(): CommandCategory {
	const searches = useConfigStore((state) => state.commandHistory);
	return useMemo(
		() => ({
			name: "History",
			visibility: "unsearched",
			commands: searches.map((search, index) => ({
				id: `history-${index}`,
				name: search,
				icon: iconSearch,
				action: { type: "insert", content: search },
			})),
		}),
		[searches],
	);
}

function useConnections(): CommandCategory {
	const connections = useConnectionList();
	const open = useConnectionNavigator();
	return useMemo(
		() => ({
			name: "Connections",
			commands: [
				...connections.map(({ id, name }) => ({
					id: `connect-${id}`,
					name: `Connect to ${name}`,
					icon: iconServer,
					binding: true as const,
					action: run(() => open(id)),
				})),
				{
					id: "new-connection",
					name: "Create new connection",
					icon: iconPlus,
					binding: true,
					action: goTo("/connections/create"),
				},
			],
		}),
		[connections],
	);
}

/** Every preference, changed in the palette itself. */
function usePreferenceCommands(): CommandCategory {
	const sections = usePreferences();
	return useMemo(
		() => ({
			name: "Preferences",
			visibility: "searched",
			commands: sections.flatMap((section) =>
				section.preferences.map(({ name, control }) => ({
					id: `pref-${slugify(`${section.name} ${name}`)}`,
					name: `${section.name} > ${name}`,
					icon: iconWrench,
					action: { type: "preference" as const, control },
				})),
			),
		}),
		[sections],
	);
}

/** What belongs to the open project: none of it while none is open. */
function useProject(): CommandCategory[] {
	const [path, go] = useAbsoluteLocation();
	const project = projectOfPath(path);
	const tables = useProjectTables(project ?? undefined);
	const router = useRouter();
	const areas = useMemo(() => projectAreas(Object.values(router.routesById)), [router]);
	const querying = /^\/runtime\/[^/]+\/query\/editor/.test(path);
	return useMemo(
		() =>
			project
				? [
						projectCommands(project, tables, areas),
						referenceCommands(project, go),
						queryCommands(querying),
					]
				: [],
		[project, tables, areas, querying],
	);
}

/** Every command there is now, in the order the palette lists them. */
export function useCatalogue(): CommandCategory[] {
	const history = useHistory();
	const connections = useConnections();
	const preferences = usePreferenceCommands();
	const project = useProject();
	const serving = useDatabaseStore((state) => state.isServing);
	return useMemo(() => {
		const [inProject, reference, query] = project;
		return [
			history,
			connections,
			inProject,
			reference,
			servingCommands(serving),
			WINDOW,
			SETTINGS,
			TOOLS,
			preferences,
			NAVIGATION,
			DEVELOPER,
			query,
		].filter((category) => category !== undefined && category.commands.length > 0);
	}, [history, connections, preferences, project, serving]) as CommandCategory[];
}
