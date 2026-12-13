import { createFileRoute } from "@tanstack/react-router";
import { useMemo } from "react";
import { useProject } from "~/features/runtime/project/context";
import { ParametersView } from "~/features/schema";
import { iconVariable } from "~/shared/assets/icons";

export const Route = createFileRoute("/runtime/$id/workbench/parameters")({
	staticData: {
		menu: {
			label: "Parameters",
			order: 5,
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
