import { Button, Group, Modal, Select, Stack, Text } from "@mantine/core";
import { useEffect, useState } from "react";
import type { ProjectTab } from "~/app/router/project-menu";
import { useAbsoluteLocation } from "~/app/router/useLocation";
import { connectionsByNamespace } from "~/rrflow/projects/project-manager";
import { iconPlay, iconPlus } from "~/shared/assets/icons";
import { Icon } from "~/shared/ui/icon/Icon";
import { dispatchIntent } from "~/shell/intents/intents";
import { useConfigStore } from "~/shell/stores/config";

/** Asks which project a view is wanted for, when none is open. */
export function ProjectChooser(props: {
	view?: ProjectTab;
	onClose: () => void;
	onOpen: (project: string, view: ProjectTab) => void;
}) {
	const { view, onClose, onOpen } = props;
	const [, navigate] = useAbsoluteLocation();
	const connections = useConfigStore((state) => state.connections);
	const projects = connectionsByNamespace(connections);
	const [chosen, setChosen] = useState<string | null>(null);

	// Each view asked for is a new question.
	// biome-ignore lint/correctness/useExhaustiveDependencies: runs for each view
	useEffect(() => setChosen(null), [view]);

	return (
		<Modal
			opened={view !== undefined}
			onClose={onClose}
			title={`Open ${view?.label ?? "workspace"}`}
		>
			<Stack>
				<Text size="sm">{view?.hint}</Text>
				{projects.length > 0 ? (
					<>
						<Select
							label="Project"
							placeholder="Choose a project"
							searchable
							value={chosen}
							onChange={setChosen}
							data={projects}
						/>
						<Button
							variant="gradient"
							disabled={!chosen}
							onClick={() => chosen && view && onOpen(chosen, view)}
						>
							Open {view?.label}
						</Button>
					</>
				) : (
					<Text size="sm">
						No project has been added yet. Start a local engine or connect to an
						existing one.
					</Text>
				)}
				<Group>
					<Button
						variant="light"
						leftSection={<Icon path={iconPlay} />}
						onClick={() => {
							onClose();
							dispatchIntent("toggle-serving");
						}}
					>
						Start local RRFlow
					</Button>
					<Button
						variant="subtle"
						leftSection={<Icon path={iconPlus} />}
						onClick={() => {
							onClose();
							navigate("/connections/create");
						}}
					>
						Connect remote engine
					</Button>
				</Group>
			</Stack>
		</Modal>
	);
}
