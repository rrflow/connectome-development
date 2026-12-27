import { createFileRoute } from "@tanstack/react-router";
import { FeatureSwitches } from "~/devkit/FeatureSwitches";
import { useProject } from "~/features/runtime/project/context";
import { useMayChange } from "~/features/runtime/project/session-access";
import { iconFlag } from "~/shared/assets/icons";

function Features() {
	const { client, sessionKey } = useProject();
	const mayChange = useMayChange("developer/features");
	return (
		<FeatureSwitches
			profile={client.profile}
			sessionKey={sessionKey}
			mayChange={mayChange}
		/>
	);
}

export const Route = createFileRoute("/runtime/$id/developer/features")({
	staticData: {
		menu: {
			label: "Features",
			order: 1,
			icon: iconFlag,
			hint: "Features still being built: which are on in this engine, and how often each is used.",
		},
	},
	component: Features,
});
