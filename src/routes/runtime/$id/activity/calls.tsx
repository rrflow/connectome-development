import { createFileRoute } from "@tanstack/react-router";
import { CallsView } from "~/features/runtime/activity/calls-view";
import { iconTransfer } from "~/shared/assets/icons";

export const Route = createFileRoute("/runtime/$id/activity/calls")({
	staticData: {
		menu: {
			label: "Calls from this window",
			order: 3,
			icon: iconTransfer,
			hint: "Each request this window sent to the engine, how long it took and how it ended.",
		},
	},
	component: CallsView,
});
