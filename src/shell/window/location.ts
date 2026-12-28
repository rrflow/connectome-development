import { useRouter } from "@tanstack/react-router";
import { useLayoutEffect, useMemo } from "react";
import { useConfigStore } from "~/config/stores/config";
import { linkedView, projectAreas } from "~/navigation/project-menu";
import { useAbsoluteLocation, useSearchParams } from "~/navigation/useLocation";
import { useEventSubscription } from "~/shared/hooks/event-bus";
import { NavigateViewEvent } from "~/shared/intents/events";
import { handleIntentRequest } from "~/shared/intents/intents";
import { projectOfPath } from "~/shared/lib/project-path";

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
