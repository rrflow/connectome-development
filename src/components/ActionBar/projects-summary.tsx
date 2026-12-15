import { Text } from "@mantine/core";

/** What runs now: the engines, and the projects each one holds. */
export function ProjectsSummary(props: {
	engines: { endpoint: string; projects: number }[];
	projects: number;
}) {
	const { engines, projects } = props;
	const running = engines.reduce((sum, engine) => sum + engine.projects, 0);
	return (
		<>
			<Text>
				One RRFlow engine serves your projects. Each project is kept in a namespace and has
				its own storage, sessions and data: nothing is shared between two of them. Starting
				one adds it to the running engine, and stopping one leaves the others running. A
				project can also run in an engine of its own.
			</Text>
			<Text
				size="sm"
				data-testid="engine-summary"
			>
				{engines.length === 0
					? "No engine is running."
					: `${running} of ${projects} projects running in ${engines.length} ${engines.length === 1 ? "engine" : "engines"}: ${engines
							.map((engine) => `${engine.endpoint} (${engine.projects})`)
							.join(", ")}`}
			</Text>
			<Text
				size="sm"
				c="dimmed"
			>
				Connectome lists the projects added here. It cannot yet find one that was never
				added, or stop one it did not start.
			</Text>
		</>
	);
}
