import { createRouter } from "@tanstack/react-router";
import { App } from "~/app/App";
import { routeTree } from "./routeTree.gen";

export const router = createRouter({
	routeTree,
	defaultPreload: false,
	// The window every route is shown in: the routes are given it, they do not import it.
	context: { Window: App },
});

declare module "@tanstack/react-router" {
	interface Register {
		router: typeof router;
	}
}
