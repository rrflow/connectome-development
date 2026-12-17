import { Alert, Modal, Stack, Text } from "@mantine/core";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { useConnectionNavigator } from "~/app/router/useConnectionNavigator";
import { useAbsoluteLocation } from "~/app/router/useLocation";
import { adapter } from "~/platform";
import { NAMESPACES_QUERY_KEY, placeProject } from "~/rrflow/projects/namespaces";
import {
	type ActivityMap,
	type AwaitedStart,
	beginAction,
	endAction,
	engines,
	freeName,
	type ListedProject,
	opensWhenStarted,
	projectName,
	type ProjectRow as Row,
	type RowAction,
} from "~/rrflow/projects/project-manager";
import type { EngramSelection, ServedEngram } from "~/rrflow/projects/served";
import { describeRrdError } from "~/rrflow/runtime";
import { iconPlay } from "~/shared/assets/icons";
import { useConfirmation } from "~/shared/ui/confirm/ConfirmationProvider";
import { ActionButton } from "~/shared/ui/controls/ActionButton";
import { Icon } from "~/shared/ui/icon/Icon";
import { persistCurrentConfig } from "~/shell/config/sync";
import { useIntent } from "~/shell/intents/useIntent";
import { useConfigStore } from "~/shell/stores/config";
import { useServingStore } from "~/shell/stores/serving";
import { AddProject } from "./AddProject";
import { CreateNamespace, NamespaceSection } from "./NamespaceSection";
import type { Placement } from "./ProjectPlacement";
import { ProjectRow, RemovalStatement, type Review } from "./ProjectRow";
import { ProjectsSummary } from "./ProjectsSummary";
import {
	disconnectProject,
	INSTANCES_QUERY_KEY,
	projectConnections,
	removeProject,
} from "./project-actions";
import { resolveServedConnection } from "./served-connection";
import { useProjects } from "./useProjects";

const without = <T,>(map: Record<string, T>, project: string) => {
	const { [project]: _dropped, ...rest } = map;
	return rest;
};

/** The projects of this computer: what runs, and how each is added, started and removed. */
export function ProjectsWindow() {
	const [opened, setOpened] = useState(false);
	/** Each row's own action in flight and its own last error. */
	const [activity, setActivity] = useState<ActivityMap>({});
	/** Projects added in this session that have no saved connection yet. */
	const [added, setAdded] = useState<ListedProject[]>([]);
	/** Installations waiting for review, each on its own project's row. */
	const [reviews, setReviews] = useState<Record<string, Review>>({});
	/** Rows whose action has not ended, known at once and not a render later. */
	const inFlight = useRef(new Set<string>());
	const awaited = useRef<AwaitedStart | undefined>(undefined);
	const queryClient = useQueryClient();
	const navigate = useConnectionNavigator();
	const [path] = useAbsoluteLocation();
	const location = useRef(path);
	location.current = path;
	const { saved, rows, groups, namespaces, problems } = useProjects(added);

	/**
	 * Runs one row's action; only that row is busy, and its failure stays on
	 * it. A row does one thing at a time: asking again while its action is in
	 * flight changes nothing, so the row is busy until that action has ended.
	 */
	const act = async (project: string, action: RowAction, work: () => Promise<void>) => {
		if (inFlight.current.has(project)) return;
		inFlight.current.add(project);
		setActivity((current) => beginAction(current, project, action));
		let error: string | undefined;
		try {
			await work();
		} catch (cause) {
			error = describeRrdError(cause);
		}
		inFlight.current.delete(project);
		setActivity((current) => endAction(current, project, error));
		void queryClient.invalidateQueries({ queryKey: INSTANCES_QUERY_KEY });
		void queryClient.invalidateQueries({ queryKey: NAMESPACES_QUERY_KEY });
	};

	/** Saves the served project's connection so it reopens; returns the connection. */
	const saveServed = async (engram: ServedEngram, placement?: Placement) => {
		const connection = resolveServedConnection(engram, placement);
		try {
			await persistCurrentConfig();
		} catch (cause) {
			throw new Error(
				`RRFlow is running, but Connectome could not save this project for reopening: ${describeRrdError(cause)}`,
			);
		}
		return connection;
	};

	const open = (connection: string) => {
		awaited.current = undefined;
		navigate(connection);
		setOpened(false);
	};

	/** The start asked for last is the one the person is taken to. */
	const awaitStart = (project: string) => {
		awaited.current = { project, from: location.current };
	};

	const close = () => {
		// Closing the dialog is going back to work: nothing opens by itself after.
		awaited.current = undefined;
		setOpened(false);
	};

	/**
	 * Installs when a reviewed plan is given, starts the engine and saves the
	 * project. It is opened only if it is still the start being waited for.
	 */
	const start = async (project: string, selection: EngramSelection, digest?: string) => {
		const engram = await adapter.serveEngram(digest, selection);
		useServingStore.getState().confirmServing(engram);
		const connection = await saveServed(engram, selection);
		// Its address may be the one it had, so what was read there is read again.
		await queryClient.resetQueries({ queryKey: ["rrd-runtime-handshake", connection] });
		// Its saved connection lists it from here on.
		setAdded((current) => current.filter((entry) => entry.project !== project));
		if (opensWhenStarted(awaited.current, project, location.current)) open(connection);
	};

	/**
	 * Asks the engine what starting `request` takes. The resolved folder, the
	 * mode the folder called for, the executable and the identity the engine
	 * planned with are frozen, so the plan applied is the plan reviewed.
	 */
	const plan = async (request: EngramSelection): Promise<Review> => {
		const value = await adapter.previewEngram(request);
		return {
			value,
			selection: {
				...request,
				project: value.project,
				mode: value.mode ?? undefined,
				installationIdentity: value.installation_identity ?? undefined,
			},
		};
	};

	const add = async (folder: string, namespace: string, endpointCredentialMapping?: string) => {
		const { executable } = useConfigStore.getState().settings.serving;
		const review = await plan({ project: folder, executable, endpointCredentialMapping });
		const project = review.value.project;
		const known = rows.find((row) => row.project === project);
		const placement: Placement = known
			? { servedAs: known.servedAs, ownEngine: known.ownEngine }
			: {
					servedAs: freeName(
						namespace,
						projectName(project),
						new Set(rows.map((row) => row.servedAs)),
					),
				};
		const selection = { ...review.selection, ...placement };
		// The project is listed from this moment, with its real state.
		setAdded((current) =>
			current.some((entry) => entry.project === project) ||
			saved.some((entry) => entry.project === project)
				? current
				: [...current, { project, name: projectName(project), ...placement }],
		);
		awaitStart(project);
		// An installed project starts straight away; any other waits for review.
		if (review.value.installation) {
			setReviews((current) => ({ ...current, [project]: { ...review, selection } }));
		} else {
			void act(project, "starting", () => start(project, selection));
		}
	};

	/** One action from the click to the open project, or to the review it needs. */
	const startRow = (project: string) => {
		const { executable } = useConfigStore.getState().settings.serving;
		awaitStart(project);
		void act(project, "starting", async () => {
			const row = rows.find((candidate) => candidate.project === project);
			const review = await plan({
				project,
				executable,
				servedAs: row?.servedAs,
				ownEngine: row?.ownEngine,
			});
			if (review.value.installation) {
				setReviews((current) => ({ ...current, [project]: review }));
			} else {
				await start(project, review.selection);
			}
		});
	};

	const install = (project: string, review: Review) => {
		// The review is spent either way: a changed plan needs a new one.
		setReviews((current) => without(current, project));
		awaitStart(project);
		void act(project, "starting", () =>
			start(project, review.selection, review.value.installation?.installation.plan_sha256),
		);
	};

	/** Keeps a stopped project under another name, or in an engine of its own. */
	const place = (project: string, placement: Placement) =>
		act(project, "placing", async () => {
			// The engine decides first; what it refuses is not saved here.
			if (placement.servedAs) await placeProject(project, placement.servedAs);
			const { connections, updateConnection, setConnections } = useConfigStore.getState();
			for (const connection of projectConnections(project)) {
				updateConnection({
					id: connection.id,
					runtimeName: placement.servedAs,
					runtimeOwnEngine: placement.ownEngine || undefined,
				});
			}
			setAdded((current) =>
				current.map((entry) =>
					entry.project === project ? { ...entry, ...placement } : entry,
				),
			);
			try {
				await persistCurrentConfig();
			} catch (cause) {
				setConnections(connections);
				throw cause;
			}
		});

	const cancelReview = (project: string) => {
		if (awaited.current?.project === project) awaited.current = undefined;
		setReviews((current) => without(current, project));
		setAdded((current) => current.filter((entry) => entry.project !== project));
	};

	const remove = (project: string) =>
		act(project, "removing", async () => {
			await removeProject(project, queryClient);
			setAdded((current) => current.filter((entry) => entry.project !== project));
			setReviews((current) => without(current, project));
		});

	const confirmRemove = useConfirmation<Row>({
		title: "Remove this project from Connectome?",
		message: (row) => <RemovalStatement row={row} />,
		dismissText: "Keep project",
		confirmText: "Remove project",
		confirmProps: { color: "red" },
		onConfirm: (row) => void remove(row.project),
	});

	useIntent("toggle-serving", (payload) => {
		setOpened(true);
		// A page whose local engine stopped asks for that project to start.
		if (payload.start) startRow(payload.start);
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
									activity={activity[row.project]}
									review={reviews[row.project]}
									canServe={adapter.isServeSupported}
									onOpen={() => {
										const engram = row.instance.engram;
										if (engram)
											void act(row.project, "opening", async () =>
												open(await saveServed(engram)),
											);
									}}
									onStart={() => startRow(row.project)}
									onStop={() =>
										void act(row.project, "stopping", async () => {
											await disconnectProject(row.project, queryClient);
											await adapter.stopEngram(row.project);
										})
									}
									onDismiss={() =>
										void act(row.project, "stopping", async () => {
											await adapter.stopEngram(row.project);
										})
									}
									taken={rows}
									namespaces={namespaces}
									onPlace={(placement) => void place(row.project, placement)}
									onRemove={() => confirmRemove(row)}
									onInstall={() => install(row.project, reviews[row.project])}
									onCancelReview={() => cancelReview(row.project)}
								/>
							))}
						</NamespaceSection>
					))}
					{adapter.isServeSupported && <CreateNamespace existing={namespaces} />}
					{rows.length === 0 && <Text c="dimmed">No projects yet. Add one below.</Text>}
					<AddProject
						canServe={adapter.isServeSupported}
						namespaces={namespaces}
						onAdd={add}
					/>
					{!adapter.isServeSupported && (
						<Text size="sm">Starting local processes requires the desktop app.</Text>
					)}
				</Stack>
			</Modal>
		</>
	);
}
