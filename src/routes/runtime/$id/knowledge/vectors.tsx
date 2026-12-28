import { createFileRoute } from "@tanstack/react-router";
import { VectorsTab } from "~/features/knowledge/vectors/vectors-tab";
import { useLensProps, useProject } from "~/project/context";
import { iconTarget } from "~/shared/assets/icons";

export const Route = createFileRoute("/runtime/$id/knowledge/vectors")({
	staticData: {
		menu: {
			label: "Vectors",
			order: 4,
			icon: iconTarget,
			hint: "Find records with similar meaning by comparing their vectors.",
			count: "collections",
		},
	},
	component: View,
});

function View() {
	const { session } = useProject();
	const lens = useLensProps();
	return session ? (
		<VectorsTab
			connection={session}
			{...lens}
		/>
	) : null;
}
