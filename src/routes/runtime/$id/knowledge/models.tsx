import { createFileRoute } from "@tanstack/react-router";
import { SchemaView } from "~/features/runtime/models/schema-view";
import { useProject } from "~/features/runtime/project/context";
import { iconModel } from "~/shared/assets/icons";

export const Route = createFileRoute("/runtime/$id/knowledge/models")({
	staticData: {
		menu: {
			label: "Schema",
			order: 2,
			icon: iconModel,
			hint: "The shapes of the data this project keeps, drawn as a diagram from the live schema, and each table's rows.",
			count: "models",
		},
	},
	component: View,
});

function View() {
	const { session, client, sessionKey, openLens } = useProject();
	return session ? (
		<SchemaView
			client={client}
			sessionKey={sessionKey}
			onOpenLens={openLens}
		/>
	) : null;
}
