import { Alert, Badge, Button, Group, Paper, SimpleGrid, Stack, Text } from "@mantine/core";
import { useState } from "react";
import { adapter } from "~/adapter";
import { useAbsoluteLocation } from "~/hooks/app/routing";
import { Explained } from "~/shared/ui/Explained";
import { dispatchIntent } from "~/shared/util/platform/intents";
import { useDatabaseStore } from "~/stores/database";

export function LocalStart() {
	const isServing = useDatabaseStore((s) => s.isServing);
	const pending = useDatabaseStore((s) => s.servePending);
	const instances = useDatabaseStore((s) => s.instances);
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
						loading={pending}
						onClick={open}
					>
						{isServing ? "Manage projects" : "Start local RRFlow"}
					</Button>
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
							Review the installation, open Data models, select a table, then browse
							its rows. Use Records & relations for connections, Vectors for
							similarity, and Storage engine for persistence evidence. Image, audio
							and video understanding require a separately configured model; storing
							their metadata does not enable inference. PostgreSQL clients and cloud
							sync are not available yet.
						</Alert>
					</>
				)}
			</Stack>
		</Paper>
	);
}
