import { createFileRoute } from "@tanstack/react-router";
import { ProjectBranches } from "~/devkit/ProjectBranches";
import { useProject } from "~/features/runtime/project/context";
import { iconBranch } from "~/shared/assets/icons";

function Branches() {
	const { client, sessionKey } = useProject();
	return (
		<ProjectBranches
			profile={client.profile}
			sessionKey={sessionKey}
		/>
	);
}

export const Route = createFileRoute("/runtime/$id/developer/branches")({
	staticData: {
		menu: {
			label: "Branches",
			order: 2,
			icon: iconBranch,
			hint: "This project's Git branches, the one checked out, and how each stands against its remote branch.",
		},
	},
	component: Branches,
});
