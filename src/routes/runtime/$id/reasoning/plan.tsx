import { createFileRoute } from "@tanstack/react-router";
import { ProjectPlanPanel } from "~/features/reasoning/plan/plan";
import { useProject } from "~/project/context";
import { iconRoutes } from "~/shared/assets/icons";

export const Route = createFileRoute("/runtime/$id/reasoning/plan")({
	staticData: {
		menu: {
			label: "Project plan",
			order: 3,
			icon: iconRoutes,
			hint: "How the engine learns this project, step by step, and what each step found.",
		},
	},
	component: View,
});

function View() {
	const { session, client, sessionKey } = useProject();
	return (
		<ProjectPlanPanel
			key={sessionKey}
			client={client}
			instance={session?.instance ?? ""}
			connected={Boolean(session)}
		/>
	);
}
