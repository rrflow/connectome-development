import { createFileRoute } from "@tanstack/react-router";
import { useMemo } from "react";
import { ParametersView } from "~/features/query/parameters/components/ParametersView";
import { useProject } from "~/project/context";
import { iconVariable } from "~/shared/assets/icons";

export const Route = createFileRoute("/runtime/$id/query/parameters")({
	staticData: {
		menu: {
			label: "Parameters",
			order: 3,
			icon: iconVariable,
			hint: "Named values this project's engine keeps with its schema. Any query reads one as $name.",
		},
	},
	component: View,
});

/** The Parameters view over this project's engine and session. */
function View() {
	const { client, session, sessionKey } = useProject();
	const workspace = useMemo(
		() => ({
			sessionKey,
			hasSession: Boolean(session),
			query: (text: string) => client.query(text),
			program: (text: string) => client.queryProgram(text),
		}),
		[client, sessionKey, session],
	);
	return <ParametersView workspace={workspace} />;
}
