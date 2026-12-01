import {
	useAbsoluteLocation,
	useConnectionAndView,
	useConnectionNavigator,
} from "~/hooks/app/routing";
import { useEventSubscription } from "~/hooks/state/event";
import { projectOfPath } from "~/shared/util/connection/connection";
import { NavigateViewEvent } from "~/shared/util/platform/global-events";

/**
 * Takes the window where an intent asks: the open project's Query view or
 * Explorer, or a view of the inherited connection that is open.
 */
export function useViewSync() {
	const [connection] = useConnectionAndView();
	const [location, navigate] = useAbsoluteLocation();
	const navigateConnection = useConnectionNavigator();

	useEventSubscription(NavigateViewEvent, (target) => {
		if (target === "project-query" || target === "project-tables") {
			const project = projectOfPath(location);
			const view = target === "project-query" ? "workbench/query" : "knowledge/tables";
			if (project) navigate(`/runtime/${project}/${view}`);
		} else if (connection) {
			navigateConnection(connection, target);
		}
	});
}
