import { createFileRoute } from "@tanstack/react-router";
import { ConnectionsView } from "~/features/system/connections/ConnectionsView";
import { iconServerSecure } from "~/shared/assets/icons";

export const Route = createFileRoute("/runtime/$id/system/connections")({
	staticData: {
		menu: {
			label: "Connections",
			order: 3,
			icon: iconServerSecure,
			hint: "Every project this app knows, and whether its engine answers right now.",
			count: "connections",
		},
	},
	component: ConnectionsView,
});
