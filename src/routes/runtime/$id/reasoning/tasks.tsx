import { createFileRoute } from "@tanstack/react-router";
import { TasksPanel } from "~/features/reasoning/tasks/Tasks";
import { useProject } from "~/project/context";
import { iconList } from "~/shared/assets/icons";

export const Route = createFileRoute("/runtime/$id/reasoning/tasks")({
	staticData: {
		menu: {
			label: "Tasks",
			order: 2,
			icon: iconList,
			hint: "Units of work the engine tracks, with the prompts that belong to each.",
		},
	},
	component: View,
});

function View() {
	const { session, client, sessionKey } = useProject();
	return (
		<TasksPanel
			key={sessionKey}
			client={client}
			instance={session?.instance ?? ""}
			connected={Boolean(session)}
		/>
	);
}
