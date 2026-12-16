import { useRouter, useRouterState } from "@tanstack/react-router";
import { useLayoutEffect, useMemo } from "react";
import { adapter } from "~/adapter";
import { PROJECT_ROUTE, projectAreas, viewAt, windowTitle } from "~/app/router/project-menu";
import { useSetting } from "~/hooks/app/config";
import { projectOfPath } from "~/shared/util/connection/connection";
import { useConfigStore } from "~/shell/stores/config";
import { useInterfaceStore } from "~/shell/stores/interface";

const NAME =
	import.meta.env.VITE_CONNECTOME_PREVIEW === "true" ? "Connectome Preview" : "Connectome";

/**
 * Keeps the window title on what the window shows: the open view and the
 * project's name, then the app's name, and whether the window is pinned.
 */
export function useWindowTitle() {
	const [pinned] = useSetting("behavior", "windowPinned");
	const router = useRouter();
	const areas = useMemo(() => projectAreas(Object.values(router.routesById)), [router]);
	const location = useRouterState({ select: (state) => state.location.pathname });
	const id = projectOfPath(location);
	const project = useConfigStore((state) =>
		id ? state.connections.find((connection) => connection.id === id)?.name : undefined,
	);
	const depth = PROJECT_ROUTE.split("/").filter(Boolean).length;
	const view = id
		? viewAt(areas, location.split("/").filter(Boolean).slice(depth).join("/"))?.tab.label
		: undefined;

	useLayoutEffect(() => {
		const title = windowTitle({ app: NAME, pinned, project, view });
		adapter.setWindowTitle(title);
		useInterfaceStore.getState().setWindowTitle(title);
	}, [pinned, project, view]);
}
