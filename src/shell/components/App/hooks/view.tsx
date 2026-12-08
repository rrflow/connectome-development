import {
	useAbsoluteLocation,
	useConnectionAndView,
	useConnectionNavigator,
} from "~/hooks/app/routing";
import { useEventSubscription } from "~/hooks/state/event";
import type { ViewPage } from "~/shared/types";
import { projectOfPath } from "~/shared/util/connection/connection";
import { NavigateViewEvent } from "~/shared/util/platform/global-events";

/**
 * Takes the window where an intent asks: the open project's Query view,
 * Explorer or Documentation, or a view of the inherited connection that is open.
 */
/** Where each project intent target lives under a project. */
const PROJECT_VIEWS: Record<string, string | undefined> = {
	"project-query": "workbench/query",
	"project-tables": "knowledge/tables",
	"project-api": "system/api",
};

export function useViewSync() {
	const [connection] = useConnectionAndView();
	const [location, navigate] = useAbsoluteLocation();
	const navigateConnection = useConnectionNavigator();

	useEventSubscription(NavigateViewEvent, (target) => {
		const projectView = PROJECT_VIEWS[target];
		if (projectView) {
			const project = projectOfPath(location);
			const view = projectView;
			if (project) navigate(`/runtime/${project}/${view}`);
		} else if (connection) {
			navigateConnection(connection, target as ViewPage);
		}
	});
}
