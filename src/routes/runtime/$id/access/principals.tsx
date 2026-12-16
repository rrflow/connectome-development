import { createFileRoute } from "@tanstack/react-router";
import { useMemo } from "react";
import { AccessView } from "~/features/access";
import { useProject } from "~/features/runtime/project/context";
import { useMayChange } from "~/features/runtime/project/session-access";
import { iconAuth } from "~/shared/assets/icons";

export const Route = createFileRoute("/runtime/$id/access/principals")({
	staticData: {
		menu: {
			label: "Principals",
			order: 1,
			icon: iconAuth,
			hint: "Who may sign in to this project's engine and what each may do: principals, roles and sign-in methods.",
		},
	},
	component: View,
});

/** The Access view over this project's engine and session. */
function View() {
	const { client, session, sessionKey } = useProject();
	const canChange = useMayChange("access/principals");
	const workspace = useMemo(
		() => ({ profile: client.profile, sessionKey, hasSession: Boolean(session), canChange }),
		[client.profile, sessionKey, session, canChange],
	);
	return <AccessView workspace={workspace} />;
}
