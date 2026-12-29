import { createFileRoute } from "@tanstack/react-router";
import { Measurements } from "~/features/engine/measurements/Measurements";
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

export const Route = createFileRoute("/runtime/$id/engine/measurements")({
	staticData: {
		menu: {
			label: "Measurements",
			order: 5,
			icon: iconChart,
			hint: "What the engine has done since it started: each kind of request, how long it took, and how long writes waited. Copy it or save it to a file.",
		},
	},
	component: EngineMeasurements,
});
