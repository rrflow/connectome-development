import { createFileRoute } from "@tanstack/react-router";
import { RecordsTab } from "~/features/knowledge/records/records-tab";
import { useLensProps, useProject } from "~/project/context";
import { iconRelation } from "~/shared/assets/icons";

export const Route = createFileRoute("/runtime/$id/knowledge/records")({
	staticData: {
		menu: {
			label: "Graph",
			order: 3,
			icon: iconRelation,
			hint: "What the project knows and how each record links to the others.",
		},
	},
	component: View,
});

function View() {
	const { session } = useProject();
	const lens = useLensProps();
	return session ? (
		<RecordsTab
			connection={session}
			{...lens}
		/>
	) : null;
}
