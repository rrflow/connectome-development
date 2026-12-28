import { createFileRoute } from "@tanstack/react-router";
import { useMemo } from "react";
import { DocumentationView } from "~/features/system/api/components/DocumentationView";
import { useProject } from "~/project/context";
import { iconAPI } from "~/shared/assets/icons";

export const Route = createFileRoute("/runtime/$id/system/api")({
	staticData: {
		menu: {
			label: "API reference",
			order: 9,
			icon: iconAPI,
			hint: "How to read and write this project's tables, and every operation this engine serves, with an example in each language.",
		},
	},
	component: View,
});

/** The Documentation view over this project's engine and session. */
function View() {
	const { endpoint, handshake, connection, client, session, sessionKey } = useProject();
	const instance = handshake?.service.instance.id ?? connection.runtimeInstance;
	const workspace = useMemo(
		() => ({
			connection: connection.id,
			client,
			sessionKey,
			endpoint,
			instance,
			hasSession: Boolean(session),
		}),
		[connection.id, client, sessionKey, endpoint, instance, session],
	);
	return <DocumentationView workspace={workspace} />;
}
