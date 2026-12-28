import { createFileRoute } from "@tanstack/react-router";
import { WorkbenchPanel } from "~/features/reasoning/workbench/Workbench";
import { useProject } from "~/project/context";
import { iconHammer } from "~/shared/assets/icons";

export const Route = createFileRoute("/runtime/$id/reasoning/workbench")({
	staticData: {
		menu: {
			label: "Workbench",
			order: 1,
			icon: iconHammer,
			hint: "Run prompts against this project and see exactly what the engine read.",
		},
	},
	component: View,
});

function View() {
	const { id, client, sessionKey, session, open, openLens, onSelect } = useProject();
	return (
		<WorkbenchPanel
			key={id}
			client={client}
			connectionId={id}
			sessionKey={sessionKey}
			connected={Boolean(session)}
			onOpenGraph={() => openLens("records")}
			onOpenStorage={() => openLens("storage")}
			onOpenRoute={open}
			onSelectRecord={(record) => {
				onSelect(record);
				openLens("records");
			}}
		/>
	);
}
