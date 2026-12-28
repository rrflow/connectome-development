import { createFileRoute } from "@tanstack/react-router";
import { useMemo } from "react";
import { ExplorerView } from "~/features/knowledge/tables/components/ExplorerView";
import { useProject } from "~/project/context";
import { iconTable } from "~/shared/assets/icons";

/** The Explorer over this project's engine session. */
function ProjectExplorer() {
	const { connection, client, session, sessionKey, open } = useProject();
	const workspace = useMemo(
		() => ({ connection: connection.id, client, sessionKey, open }),
		[connection.id, client, sessionKey, open],
	);
	return session ? <ExplorerView workspace={workspace} /> : null;
}

export const Route = createFileRoute("/runtime/$id/knowledge/tables")({
	staticData: {
		menu: {
			label: "Tables",
			order: 1,
			icon: iconTable,
			hint: "The project's tables and the records each one holds now: browse, filter, inspect, create, edit and retire them.",
			count: "tables",
		},
	},
	component: ProjectExplorer,
});
