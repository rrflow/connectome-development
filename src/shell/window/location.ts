import { useRouter } from "@tanstack/react-router";
import { useLayoutEffect, useMemo } from "react";
import { linkedView, projectAreas } from "~/app/router/project-menu";
import { useAbsoluteLocation, useSearchParams } from "~/hooks/app/routing";
import { useEventSubscription } from "~/hooks/state/event";
import { projectOfPath } from "~/shared/util/connection/connection";
import { NavigateViewEvent } from "~/shared/util/platform/global-events";
import { handleIntentRequest } from "~/shared/util/platform/intents";
import { useConfigStore } from "~/shell/stores/config";

const HOME = "/overview";

/** Opens the window where it was left, and remembers where it goes next. */
export function useRememberedLocation() {
	const [path, navigate] = useAbsoluteLocation();
	const { intent } = useSearchParams();

	useLayoutEffect(() => {
		const { activeResource, setActiveResource } = useConfigStore.getState();
		if (path !== "/") setActiveResource(path);
		else navigate(activeResource && activeResource !== "/" ? activeResource : HOME);
	}, [path]);

	useLayoutEffect(() => {
		if (intent) handleIntentRequest(intent);
	}, [intent]);
}

/**
 * Takes the window where an intent or a `connectome://` link asks: any view of
 * the open project, named by its path. A request that names no view opens
 * nothing.
 */
export function useLinkedViews() {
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
