import type { AnyRoute } from "@tanstack/react-router";
import type { MenuCountId } from "./menu";

/** The path every project view lives under. */
export const PROJECT_ROUTE = "/runtime/$id";

export interface ProjectTab {
	label: string;
	icon: string;
	hint: string;
	count?: MenuCountId;
	/** The view's path under the project. */
	path: string;
}

export interface ProjectArea {
	/** The folder's name, which is also the first segment of every tab's path. */
	id: string;
	label: string;
	icon: string;
	hint: string;
	tabs: ProjectTab[];
}

const underProject = (fullPath: string) =>
	fullPath.slice(PROJECT_ROUTE.length).replace(/^\/+|\/+$/g, "");

/**
 * Builds the area rail and every area's tabs from the route tree. A folder's
 * `route.tsx` declares its area; each route file inside it that declares a menu
 * entry is a tab of that area. Nothing is listed by hand, so a view is a tab
 * exactly when its file sits in an area's folder.
 */
export function projectAreas(routes: Iterable<AnyRoute>): ProjectArea[] {
	const all = [...routes];
	const areas: { order: number; area: ProjectArea }[] = [];
	for (const route of all) {
		const declared = route.options.staticData?.area;
		const full: string = route.fullPath ?? "";
		if (!declared || !full.startsWith(`${PROJECT_ROUTE}/`)) continue;
		const id = underProject(full);
		const tabs = all
			.flatMap((candidate) => {
				const menu = candidate.options.staticData?.menu;
				const path: string = candidate.fullPath ?? "";
				if (!menu || !path.startsWith(`${full}/`)) return [];
				return [{ order: menu.order, tab: { ...menu, path: underProject(path) } }];
			})
			.sort((a, b) => a.order - b.order || a.tab.label.localeCompare(b.tab.label))
			.map(({ tab: { label, icon, hint, count, path } }) => ({
				label,
				icon,
				hint,
				count,
				path,
			}));
		if (tabs.length === 0) continue;
		areas.push({
			order: declared.order,
			area: { id, label: declared.label, icon: declared.icon, hint: declared.hint, tabs },
		});
	}
	return areas.sort((a, b) => a.order - b.order).map(({ area }) => area);
}

/** The area a project path belongs to: the folder it sits in. */
export function areaOf(areas: ProjectArea[], path: string): ProjectArea | undefined {
	return areas.find((area) => path === area.id || path.startsWith(`${area.id}/`));
}

/** The tab a path under the project shows, with its area. The longest tab path wins. */
export function viewAt(
	areas: ProjectArea[],
	path: string,
): { area: ProjectArea; tab: ProjectTab } | undefined {
	const clean = path.split(/[?#]/)[0].replace(/^\/+|\/+$/g, "");
	let found: { area: ProjectArea; tab: ProjectTab } | undefined;
	for (const area of areas) {
		for (const tab of area.tabs) {
			const matches = clean === tab.path || clean.startsWith(`${tab.path}/`);
			if (matches && (!found || tab.path.length > found.tab.path.length)) {
				found = { area, tab };
			}
		}
	}
	return found;
}

/** The window title: the open view, then the project, then the app's name. */
export function windowTitle(parts: {
	app: string;
	pinned: boolean;
	project?: string;
	view?: string;
}): string {
	const head = [parts.view, parts.project, parts.app].filter(Boolean).join(" - ");
	return parts.pinned ? `${head} (Pinned)` : head;
}

/**
 * Addresses views had before, and where they live now, for a saved address and
 * for a `connectome://` link alike.
 * The smoke suite pins this ("addresses saved before these areas still open
 * their view"). Pre-release policy says no compatibility, so whether to retire
 * it is the owner's decision at the reorganization; until then nothing that
 * opened before stops opening.
 */
export const MOVED_VIEWS: Record<string, string> = {
	tasks: "reasoning/tasks",
	workbench: "reasoning/workbench",
	plan: "reasoning/plan",
	api: "system/api",
	"knowledge/storage": "engine/storage",
	"workbench/query": "query/editor",
	"workbench/functions": "query/functions",
	"workbench/parameters": "query/parameters",
	"workbench/flights": "reasoning/flights",
	"workbench/visuals": "overview/visuals",
	"system/storage": "engine/storage",
	"system/access": "access/principals",
	"system/policies": "access/policies",
};

/** The two short deep-link hosts the desktop app has always answered. */
const LINK_ALIASES: Record<string, string> = {
	query: "query/editor",
	tables: "knowledge/tables",
};

/**
 * The project view a `connectome://` link names: `connectome://query` and
 * `connectome://tables` keep their meaning, and any other link names a view by
 * its path, such as `connectome://knowledge/models`. A link that names no view
 * of the route tree opens nothing.
 */
export function linkedView(areas: ProjectArea[], host: string, path = ""): string | undefined {
	const named =
		LINK_ALIASES[host] ?? [host, path.replace(/^\/+|\/+$/g, "")].filter(Boolean).join("/");
	const moved = MOVED_VIEWS[named] ?? named;
	if (viewAt(areas, moved)) return moved;
	return areas.find((area) => area.id === named)?.tabs[0]?.path;
}
