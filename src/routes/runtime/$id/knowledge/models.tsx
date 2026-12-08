import { createFileRoute } from "@tanstack/react-router";
import { isSchemaTab, type SchemaTab, SchemaView } from "~/features/runtime/models/schema-view";
import { useProject } from "~/features/runtime/project/context";
import { iconModel } from "~/shared/assets/icons";

export const Route = createFileRoute("/runtime/$id/knowledge/models")({
	staticData: {
		menu: {
			label: "Schema",
			order: 2,
			icon: iconModel,
			hint: "The shapes of the data this project keeps: a diagram from the live schema, each table's rows, the table designer and file import.",
			count: "models",
		},
	},
	validateSearch: (search: Record<string, unknown>): { tab?: SchemaTab; table?: string } => ({
		...(isSchemaTab(search.tab) ? { tab: search.tab } : {}),
		...(typeof search.table === "string" ? { table: search.table } : {}),
	}),
	component: View,
});

function View() {
	const { connection, session, client, sessionKey, openLens } = useProject();
	const { tab, table } = Route.useSearch();
	const navigate = Route.useNavigate();
	return session ? (
		<SchemaView
			connection={connection.id}
			client={client}
			sessionKey={sessionKey}
			onOpenLens={openLens}
			tab={tab ?? "diagram"}
			onTab={(next) => navigate({ search: { tab: next }, replace: true })}
			onDesign={(name) =>
				navigate({ search: { tab: "design", ...(name ? { table: name } : {}) } })
			}
			table={table}
		/>
	) : null;
}
