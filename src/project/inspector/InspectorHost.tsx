import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { RecordEditor } from "~/project/inspector/RecordEditor";
import { RecordInspector } from "~/project/inspector/RecordInspector";
import { type RecordReference, referenceKey, referenceQuery } from "~/rrflow/client/references";
import { schemaQueryKey } from "~/rrflow/client/schema-views";
import type { RrdSessionClient } from "~/rrflow/session";
import { useInspector } from "~/shared/ui/inspector/store";
import { useConfigStore } from "~/shell/stores/config";

export interface InspectorHostProps {
	client: RrdSessionClient;
	sessionKey: string;
	/** The project's connection, whose Query view gets a tab from "Query this record". */
	connection: string;
	/** Opens another view of the project by its path under the project. */
	onOpenView: (path: string) => void;
	/** The view on screen; the inspector and the editor close when it changes. */
	route: string;
}

/**
 * The record inspector and record editor of one open project. Any view opens a
 * record through `useInspector`; this host reads it over the project's session
 * and shows it in the window's details column.
 */
export function InspectorHost({
	client,
	sessionKey,
	connection,
	onOpenView,
	route,
}: InspectorHostProps) {
	// Read only while something is open; the Schema view and the Explorer
	// read the same schema under the same key.
	const active = useInspector((state) => state.history.length > 0 || state.editor !== null);
	const schema = useQuery({
		queryKey: schemaQueryKey(sessionKey),
		queryFn: () => client.schema(),
		enabled: active,
		retry: false,
	});
	const tables = schema.data?.tables ?? [];

	useEffect(() => {
		void route;
		void sessionKey;
		const { close, closeEditor } = useInspector.getState();
		close();
		closeEditor();
	}, [route, sessionKey]);

	const query = (reference: RecordReference) => {
		useConfigStore.getState().addQueryTab(connection, {
			type: "config",
			name: referenceKey(reference),
			query: `${referenceQuery(reference)};\n`,
		});
		onOpenView("query/editor");
	};

	return (
		<>
			<RecordInspector
				client={client}
				sessionKey={sessionKey}
				tables={tables}
				onQuery={query}
			/>
			<RecordEditor
				client={client}
				sessionKey={sessionKey}
				tables={tables}
			/>
		</>
	);
}
