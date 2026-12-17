import { Alert, Button, Group, Modal, Stack, Text } from "@mantine/core";
import { useState } from "react";
import { adapter } from "~/platform";
import { engines, type ProjectRow as Row } from "~/rrflow/projects/project-manager";
import { describeRrdError } from "~/rrflow/runtime";
import { iconPlay } from "~/shared/assets/icons";
import { useConfirmation } from "~/shared/ui/confirm/ConfirmationProvider";
import { ActionButton } from "~/shared/ui/controls/ActionButton";
import { Explained } from "~/shared/ui/Explained";
import { Icon } from "~/shared/ui/icon/Icon";
import { showError } from "~/shared/ui/notices/notify";
import { useIntent } from "~/shell/intents/useIntent";
import { AddProject } from "./AddProject";
import { DeleteProject } from "./DeleteProject";
import { CreateNamespace, NamespaceSection } from "./NamespaceSection";
import { ProjectRow, RemovalStatement, removalTitle } from "./ProjectRow";
import { ProjectsSummary } from "./ProjectsSummary";
import { useRowActions } from "./useRowActions";

/** The projects of this computer: what runs, and how each is added, started and removed. */
export function ProjectsWindow() {
	const [opened, setOpened] = useState(false);
	/** The project whose data a person is asked about. */
	const [deleting, setDeleting] = useState<string>();
	const does = useRowActions(() => setOpened(false));
	const { rows, groups, namespaces, problems } = does;

	const close = () => {
		does.stopWaiting();
		setOpened(false);
	};

	const openScratch = () => {
		setOpened(true);
		does.addScratch().catch((cause) =>
			showError({
				title: "A scratch project could not be opened",
				content: describeRrdError(cause),
			}),
		);
	};

	const confirmRemove = useConfirmation<Row>({
		title: removalTitle,
		message: (row) => <RemovalStatement row={row} />,
		dismissText: "Keep project",
		confirmText: (row) => (row.scratch ? "Discard it" : "Remove project"),
		confirmProps: { color: "red" },
		onConfirm: (row) => void does.remove(row),
	});

	const confirmStartOver = useConfirmation<Row>({
		title: "Start over with an empty project?",
		message: (row) =>
			`Everything in "${row.name}" is deleted for good. Its query tabs stay, to run again.`,
		dismissText: "Keep it as it is",
		confirmText: "Start over",
		confirmProps: { color: "red" },
		onConfirm: (row) => void does.startOver(row),
	});

	useIntent("open-scratch", openScratch);

	useIntent("toggle-serving", (payload) => {
		setOpened(true);
		// A page whose local engine stopped asks for that project to start.
		if (payload.start) does.startRow(payload.start);
	});

	return (
		<>
			<ActionButton
				label="Manage projects"
				aria-label="Manage projects"
				variant="subtle"
				onClick={() => setOpened(true)}
			>
				<Icon path={iconPlay} />
			</ActionButton>
			<Modal
				opened={opened}
				onClose={close}
				title="Projects"
				size="xl"
			>
				<Stack>
					<ProjectsSummary
						engines={engines(rows)}
						projects={rows.length}
					/>
					{problems.map(({ title, error }) => (
						<Alert
							key={title}
							color="red"
							title={title}
						>
							{describeRrdError(error)}
						</Alert>
					))}
					{groups.map((group) => (
						<NamespaceSection
							key={group.namespace}
							group={group}
						>
							{group.rows.map((row) => (
								<ProjectRow
									key={row.project}
									row={row}
									activity={does.activity[row.project]}
									review={does.reviews[row.project]}
									canServe={adapter.isServeSupported}
									onOpen={() => does.openRow(row)}
									onStart={() => does.startRow(row.project)}
									onStop={() => void does.stop(row.project)}
									onDismiss={() => void does.dismiss(row.project)}
									taken={rows}
									namespaces={namespaces}
									onPlace={(placement) => void does.place(row.project, placement)}
									onRemove={() => confirmRemove(row)}
									onDelete={() => setDeleting(row.project)}
									onStartOver={() => confirmStartOver(row)}
									onInstall={() =>
										does.install(row.project, does.reviews[row.project])
									}
									onCancelReview={() => does.cancelReview(row.project)}
								/>
							))}
						</NamespaceSection>
					))}
					{adapter.isServeSupported && <CreateNamespace existing={namespaces} />}
					{rows.length === 0 && <Text c="dimmed">No projects yet. Add one below.</Text>}
					<AddProject
						canServe={adapter.isServeSupported}
						namespaces={namespaces}
						onAdd={does.add}
					/>
					{adapter.isServeSupported && (
						<Group>
							<Button
								variant="light"
								onClick={openScratch}
							>
								Open a scratch project
							</Button>
							<Explained help="An empty project to try something in, with no folder to choose and nothing to review. It is deleted when you discard it or close Connectome.">
								<Text c="dimmed">No folder needed</Text>
							</Explained>
						</Group>
					)}
					{!adapter.isServeSupported && (
						<Text size="sm">Starting local processes requires the desktop app.</Text>
					)}
				</Stack>
			</Modal>
			<DeleteProject
				project={deleting}
				onClose={() => setDeleting(undefined)}
				onDelete={async (plan, name) => {
					if (deleting !== undefined) await does.deleteData(deleting, plan, name);
				}}
			/>
		</>
	);
}
