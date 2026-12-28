import { createFileRoute } from "@tanstack/react-router";
import { useMemo } from "react";
import { FunctionsView } from "~/features/query/functions/components/FunctionsView";
import { useProject } from "~/project/context";
import { iconFunction } from "~/shared/assets/icons";

export const Route = createFileRoute("/runtime/$id/query/functions")({
	staticData: {
		menu: {
			label: "Functions",
			order: 2,
			icon: iconFunction,
			hint: "The small programs this project's engine runs in a sandbox: write one, give it a typed input and output, and run it.",
		},
	},
	component: View,
});

/** The Functions view over this project's engine and session. */
function View() {
	const { client, session, sessionKey } = useProject();
	const workspace = useMemo(
		() => ({ profile: client.profile, sessionKey, hasSession: Boolean(session) }),
		[client.profile, sessionKey, session],
	);
	return <FunctionsView workspace={workspace} />;
}
