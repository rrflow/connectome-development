import { createFileRoute, Outlet } from "@tanstack/react-router";
import { iconQuery } from "~/shared/assets/icons";

export const Route = createFileRoute("/runtime/$id/query")({
	staticData: {
		area: {
			label: "Query",
			order: 2,
			icon: iconQuery,
			hint: "Read and change the project's data in rrflowQL, with the functions and values its queries use.",
		},
	},
	component: Outlet,
});
