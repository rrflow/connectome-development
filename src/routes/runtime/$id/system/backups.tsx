import { createFileRoute } from "@tanstack/react-router";
import { BackupsView } from "~/features/runtime/backups/backups-view";
import { useProject } from "~/features/runtime/project/context";
import { iconHistory } from "~/shared/assets/icons";

export const Route = createFileRoute("/runtime/$id/system/backups")({
	staticData: {
		menu: {
			label: "Backups",
			order: 10,
			icon: iconHistory,
			hint: "Back up the whole instance, list the backups and restore one beside the running engram.",
		},
	},
	component: View,
});

function View() {
	const { session, client, sessionKey } = useProject();
	return session ? (
		<BackupsView
			connection={session}
			client={client}
			sessionKey={sessionKey}
		/>
	) : null;
}
