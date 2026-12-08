import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useMemo } from "react";
import { QueryView } from "~/features/query";
import { databaseQuery } from "~/features/runtime/api/queries";
import { useProject } from "~/features/runtime/project/context";
import { databaseQueryKey } from "~/features/runtime/types";
import { schemaQueryKey } from "~/rrflow/client/schema-views";
import { iconQuery } from "~/shared/assets/icons";

/** The Query view over this project's engine session and schema. */
function ProjectQuery() {
	const { connection, client, session, sessionKey } = useProject();
	const queries = useQueryClient();
	const database = useQuery({ ...databaseQuery(client, sessionKey), enabled: Boolean(session) });
	const schema = database.isError ? null : database.data;
	const workspace = useMemo(
		() => ({
			connection: connection.id,
			client,
			sessionKey,
			schema,
			unavailable: null,
			// A program run in the editor can add or drop tables.
			onProgramCommitted: async () => {
				await queries.invalidateQueries({ queryKey: databaseQueryKey(sessionKey) });
				await queries.invalidateQueries({ queryKey: schemaQueryKey(sessionKey) });
			},
		}),
		[connection.id, client, sessionKey, schema],
	);
	return session ? <QueryView workspace={workspace} /> : null;
}

export const Route = createFileRoute("/runtime/$id/workbench/query")({
	staticData: {
		menu: {
			label: "Query lab",
			order: 3,
			icon: iconQuery,
			hint: "Run rrflowQL scripts and see the rows, how the engine chose to find them, and what they link.",
		},
	},
	component: ProjectQuery,
});
