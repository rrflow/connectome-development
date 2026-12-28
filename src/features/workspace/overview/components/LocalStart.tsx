import {
	Alert,
	Badge,
	Button,
	Group,
	Paper,
	SimpleGrid,
	Stack,
	Text,
	Tooltip,
} from "@mantine/core";
import { useState } from "react";
import { useAbsoluteLocation } from "~/navigation/useLocation";
import { adapter } from "~/platform/current-adapter";
import { useIsServing, useServingStore } from "~/rrflow/projects/serving";
import { dispatchIntent } from "~/shared/intents/intents";
import { Explained } from "~/ui/Explained";

/** Whether an engine runs on this computer, and how to start or reach one. */
export function LocalStart() {
	const isServing = useIsServing();
	const instances = useServingStore((s) => s.instances);
	const ready = Object.values(instances).filter((instance) => instance.state === "ready");
	const running = ready.length;
	const engines = new Set(ready.map((instance) => instance.engram?.endpoint)).size;
	const [, navigate] = useAbsoluteLocation();
	const [learn, setLearn] = useState(false);
	const open = () => dispatchIntent("toggle-serving");
	return (
		<Paper
			withBorder
			p="md"
			radius="md"
			mb="xl"
		>
			<Stack>
				<Explained help="Open a project to query its data, inspect relationships and vectors, or use the workbench. The tools are always available in the sidebar.">
					<Text
						size="xl"
						fw={700}
					>
						Local RRFlow
					</Text>
				</Explained>
				<Group aria-label="Engine availability">
					<Badge
						variant="light"
						color={running > 0 ? "green" : "gray"}
					>
						{running > 0
							? `${running} project${running === 1 ? "" : "s"} running in ${engines} engine${engines === 1 ? "" : "s"}`
							: "No running local engine reported"}
					</Badge>
					<Text
						size="xs"
						c="dimmed"
					>
						Cloud synchronization is not implemented.
					</Text>
				</Group>
				<Group>
					<Button
						size="md"
						disabled={!adapter.isServeSupported}
						onClick={open}
					>
						{isServing ? "Manage projects" : "Start local RRFlow"}
					</Button>
					<Tooltip
						multiline
						w={280}
						label="An empty project to try something in, with nothing to set up. It is deleted when you discard it or close Connectome."
					>
						<Button
							variant="light"
							disabled={!adapter.isServeSupported}
							onClick={() => dispatchIntent("open-scratch")}
						>
							Open a scratch project
						</Button>
					</Tooltip>
					<Button
						variant="light"
						onClick={() => navigate("/connections/create")}
					>
						Connect remote engine
					</Button>
					<Button
						variant="light"
						onClick={() => setLearn(!learn)}
						aria-expanded={learn}
					>
						How RRFlow fits together
					</Button>
				</Group>
				{!adapter.isServeSupported && (
					<Text size="sm">
						Local startup uses the Connectome desktop bundle. This browser view can
						preview the interface and connect to public discovery endpoints.
					</Text>
				)}
				{learn && (
					<>
						<SimpleGrid cols={{ base: 1, sm: 3 }}>
							<Paper
								withBorder
								p="md"
							>
								<Text fw={700}>rrflowDB - Your data</Text>
								<Text size="sm">
									One database for typed records, graph relationships, vectors,
									events, time series and spatial data.
								</Text>
							</Paper>
							<Paper
								withBorder
								p="md"
							>
								<Text fw={700}>rrflowQL - Your questions</Text>
								<Text size="sm">
									Query the engine with explicit time and bounded work. Inspect
									results and their read cursor.
								</Text>
							</Paper>
							<Paper
								withBorder
								p="md"
							>
								<Text fw={700}>rrflowKV - Your persistence</Text>
								<Text size="sm">
									The native Rust storage layer keeps committed data across
									restarts.
								</Text>
							</Paper>
						</SimpleGrid>
						<Alert
							title="Start here"
							color="violet"
						>
							Review the installation, then open Knowledge. Tables lists what is kept
							and each table's rows, Graph shows how records are connected, and
							Vectors finds similar ones. Engine, under Storage, shows what is written
							to disk. Image, audio and video understanding require a separately
							configured model; storing their metadata does not enable inference.
							PostgreSQL clients and cloud sync are not available yet.
						</Alert>
					</>
				)}
			</Stack>
		</Paper>
	);
}
