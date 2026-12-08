import { useAbsoluteLocation } from "~/hooks/app/routing";
import { useEventSubscription } from "~/hooks/state/event";
import { projectOfPath } from "~/shared/util/connection/connection";
import { NavigateViewEvent } from "~/shared/util/platform/global-events";

/**
 * Takes the window where an intent asks: the open project's Query view or
 * Explorer.
 */
export function useViewSync() {
	const [location, navigate] = useAbsoluteLocation();

	useEventSubscription(NavigateViewEvent, (target) => {
		const project = projectOfPath(location);
		const view = target === "project-query" ? "workbench/query" : "knowledge/tables";
		if (project) navigate(`/runtime/${project}/${view}`);
	});
}
