import { createFileRoute, Outlet } from "@tanstack/react-router";
import { iconWrench } from "~/shared/assets/icons";

export const Route = createFileRoute("/runtime/$id/developer")({
	staticData: {
		area: {
			label: "Developer",
			order: 9,
			icon: iconWrench,
			hint: "For staff: features still being built, switched in the engine, and what they show.",
		},
	},
	component: Outlet,
});
