import { createRootRouteWithContext } from "@tanstack/react-router";
import type { ComponentType } from "react";

/**
 * What the application hands the routes when it creates the router. The
 * routes are below the application, so they are given the window they are
 * shown in; they do not import it.
 */
export interface RouterContext {
	Window: ComponentType;
}

function Root() {
	const { Window } = Route.useRouteContext();
	return <Window />;
}

export const Route = createRootRouteWithContext<RouterContext>()({ component: Root });
