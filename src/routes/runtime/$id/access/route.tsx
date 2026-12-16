import { createFileRoute, Outlet } from "@tanstack/react-router";
import { iconAuth } from "~/shared/assets/icons";

export const Route = createFileRoute("/runtime/$id/access")({
	staticData: {
		area: {
			label: "Access",
			order: 7,
			icon: iconAuth,
			hint: "Who may use this project's engine, what each may do, and the limits it enforces.",
		},
	},
	component: Outlet,
});
