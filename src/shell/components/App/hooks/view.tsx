import { useRouter } from "@tanstack/react-router";
import { useMemo } from "react";
import { linkedView, projectAreas } from "~/app/router/project-menu";
import { useAbsoluteLocation } from "~/hooks/app/routing";
import { useEventSubscription } from "~/hooks/state/event";
import { projectOfPath } from "~/shared/util/connection/connection";
import { NavigateViewEvent } from "~/shared/util/platform/global-events";

/**
 * Takes the window where an intent or a `connectome://` link asks: any view of
 * the open project, named by its path. A request that names no view opens
 * nothing.
 */
export function useViewSync() {
	const router = useRouter();
	const areas = useMemo(() => projectAreas(Object.values(router.routesById)), [router]);
	const [location, navigate] = useAbsoluteLocation();

	useEventSubscription(NavigateViewEvent, (target) => {
		const project = projectOfPath(location);
		const [host, ...rest] = target.split("/");
		const view = linkedView(areas, host, rest.join("/"));
		if (project && view) navigate(`/runtime/${encodeURIComponent(project)}/${view}`);
	});
}
