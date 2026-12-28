import { createFileRoute } from "@tanstack/react-router";
import { ProjectHome } from "~/features/overview/home/ProjectHome";
import { iconHome } from "~/shared/assets/icons";

export const Route = createFileRoute("/runtime/$id/overview/")({
	staticData: {
		menu: {
			label: "Home",
			order: 1,
			icon: iconHome,
			hint: "What this project holds right now, and where to go next.",
		},
	},
	component: View,
});

function View() {
	return <ProjectHome />;
}
