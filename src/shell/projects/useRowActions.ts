import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { useConfigStore } from "~/config/stores/config";
import { useConnectionNavigator } from "~/navigation/useConnectionNavigator";
import { useAbsoluteLocation } from "~/navigation/useLocation";
import { adapter } from "~/platform/current-adapter";
import type { ProjectDeletionPlan } from "~/rrflow/projects/deletion";
import { NAMESPACES_QUERY_KEY, placeProject } from "~/rrflow/projects/namespaces";
import {
	type ActivityMap,
	type AwaitedStart,
	beginAction,
	DEFAULT_NAMESPACE,
	endAction,
	freeName,
	type ListedProject,
	opensWhenStarted,
	projectName,
	type ProjectRow as Row,
	type RowAction,
} from "~/rrflow/projects/project-manager";
import { discardScratchFolder, openScratchFolder } from "~/rrflow/projects/scratch";
import type { EngramSelection, ServedEngram } from "~/rrflow/projects/served";
import { useServingStore } from "~/rrflow/projects/serving";
import { describeRrdError } from "~/rrflow/runtime";
import { resolveServedConnection } from "~/shell/connections/served-connection";
import { persistCurrentConfig } from "~/shell/sync/sync";
import type { Placement } from "./ProjectPlacement";
import { type Review } from "./ProjectRow";
import {
	deleteProject,
	disconnectProject,
	INSTANCES_QUERY_KEY,
	projectConnections,
	removeProject,
} from "./project-actions";
import { useProjects } from "./useProjects";

/** The plan a person accepted, when there is an installation to accept. */
const digestOf = (review: Review) => review.value.installation?.installation.plan_sha256;

const without = <T>(map: Record<string, T>, project: string) => {
	const { [project]: _dropped, ...rest } = map;
	return rest;
};

/**
 * What each project in the projects window can be asked to do, and what came
 * of it. A row's own action and its own failure never touch another row.
 * `onOpened` is told when a project a person waited for is opened.
 */
export function useRowActions(onOpened: () => void) {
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
	const projects = useProjects(added);
	const { saved, rows } = projects;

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
		// An open view of it shows what its engine answers now, not what it answered before.
		for (const { id } of projectConnections(project)) {
			void queryClient.invalidateQueries({ queryKey: ["rrd-runtime-handshake", id] });
		}
	};

	/** Saves the served project's connection so it reopens; returns the connection. */
	const saveServed = async (
		engram: ServedEngram,
		placement: Placement & { scratch?: boolean },
	) => {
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
		onOpened();
	};

	/** The start asked for last is the one the person is taken to. */
	const awaitStart = (project: string) => {
		awaited.current = { project, from: location.current };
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
				scratch: row?.scratch,
			});
			if (review.value.installation && !row?.scratch) {
				setReviews((current) => ({ ...current, [project]: review }));
			} else {
				await start(project, review.selection, digestOf(review));
			}
		});
	};

	/** Installs and starts a scratch project. Its folder is Connectome's own, so there is nothing to review. */
	const startScratch = async (project: string, servedAs: string) => {
		const { executable } = useConfigStore.getState().settings.serving;
		const review = await plan({ project, executable, servedAs, scratch: true });
		await start(project, review.selection, digestOf(review));
	};

	/** A new, empty scratch project, opened as soon as it runs. */
	const addScratch = async () => {
		const project = await openScratchFolder();
		const name = projectName(project);
		const servedAs = freeName(
			DEFAULT_NAMESPACE,
			name,
			new Set(rows.map((row) => row.servedAs)),
		);
		setAdded((current) => [...current, { project, name, servedAs, scratch: true }]);
		awaitStart(project);
		void act(project, "starting", () => startScratch(project, servedAs));
	};

	/** Deletes what is in a scratch project and starts it empty, under the same name. */
	const startOver = (row: Row) => {
		awaitStart(row.project);
		return act(row.project, "emptying", async () => {
			await disconnectProject(row.project, queryClient);
			await discardScratchFolder(row.project);
			await startScratch(await openScratchFolder(projectName(row.project)), row.servedAs);
		});
	};

	const install = (project: string, review: Review) => {
		// The review is spent either way: a changed plan needs a new one.
		setReviews((current) => without(current, project));
		awaitStart(project);
		void act(project, "starting", () => start(project, review.selection, digestOf(review)));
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

	const remove = ({ project, scratch }: Row) =>
		act(project, "removing", async () => {
			await removeProject({ project, scratch }, queryClient);
			setAdded((current) => current.filter((entry) => entry.project !== project));
			setReviews((current) => without(current, project));
		});

	/** Closing the window is going back to work: nothing opens by itself after. */
	const stopWaiting = () => {
		awaited.current = undefined;
	};

	const openRow = (row: Row) => {
		const { engram } = row.instance;
		if (engram)
			void act(row.project, "opening", async () => open(await saveServed(engram, row)));
	};

	const stop = (project: string) =>
		act(project, "stopping", async () => {
			await disconnectProject(project, queryClient);
			await adapter.stopEngram(project);
		});

	const dismiss = (project: string) =>
		act(project, "stopping", async () => {
			await adapter.stopEngram(project);
		});

	/** Deletes a stopped project's data as `plan` says, and takes it off the list. */
	const deleteData = async (project: string, plan: ProjectDeletionPlan, name: string) => {
		await deleteProject(project, plan, name, queryClient);
		setAdded((current) => current.filter((entry) => entry.project !== project));
	};

	return {
		...projects,
		activity,
		reviews,
		add,
		addScratch,
		cancelReview,
		deleteData,
		dismiss,
		install,
		openRow,
		place,
		remove,
		startOver,
		startRow,
		stop,
		stopWaiting,
	};
}
