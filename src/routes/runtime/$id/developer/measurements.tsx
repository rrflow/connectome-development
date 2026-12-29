import { createFileRoute } from "@tanstack/react-router";
import { Measurements } from "~/devkit/Measurements";
import { useProject } from "~/project/context";
import { iconChart } from "~/shared/assets/icons";

function EngineMeasurements() {
	const { client, sessionKey } = useProject();
	return (
		<Measurements
			profile={client.profile}
			sessionKey={sessionKey}
		/>
	);
}

export const Route = createFileRoute("/runtime/$id/developer/measurements")({
	staticData: {
		menu: {
			label: "Measurements",
			order: 3,
			icon: iconChart,
			hint: "What the engine has done since it started: each kind of request, how long it took, and how long writes waited. Copy it or save it to a file.",
		},
	},
	component: EngineMeasurements,
});
