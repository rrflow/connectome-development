import type { Namespace, ProjectInstance } from "~/rrflow/projects/served";

/**
 * The project manager's rules, without a screen: which projects it lists, what
 * each row may do, and what removing one says. Every row is decided from that
 * project's own instance and its own action in flight, so nothing one project
 * does can disable another project, the add form or the dialog.
 */

/** A project Connectome lists: its canonical folder and the name it shows. */
export interface ListedProject {
	project: string;
	name: string;
	/** The `namespace::project` it is kept under; absent until it has one. */
	servedAs?: string;
	/** Whether it runs in an engine process of its own. */
	ownEngine?: boolean;
	/** Whether it is deleted when it is discarded or Connectome closes. */
	scratch?: boolean;
}

/** The namespace a project is in until a person puts it elsewhere. */
export const DEFAULT_NAMESPACE = "default";

/** The engine's rule for each part of a name (`StoreAddress`). */
const NAME_PART = /^[a-z0-9][a-z0-9_-]{0,63}$/;

/** The nearest part of a name the engine takes to what a folder is called. */
export function namePart(text: string): string {
	const part = text
		.toLowerCase()
		.replace(/[^a-z0-9_-]+/g, "-")
		.replace(/^[^a-z0-9]+|-+$/g, "")
		.slice(0, 64);
	return part || "project";
}

export const splitName = (servedAs: string) => {
	const [namespace = DEFAULT_NAMESPACE, name = ""] = servedAs.split("::");
	return { namespace, name };
};

/** `namespace::project`, numbered when that name is taken. */
export function freeName(namespace: string, project: string, taken: ReadonlySet<string>): string {
	const base = namePart(project).slice(0, 60);
	for (let count = 1; ; count++) {
		const name = `${namespace}::${count === 1 ? base : `${base}-${count}`}`;
		if (!taken.has(name)) return name;
	}
}

/**
 * Every listed project with a name: the one it has, else a free one in the
 * default namespace made from its folder. Names people chose are kept first,
 * so a made-up one never takes one of theirs.
 */
export function nameProjects(listed: ListedProject[]): (ListedProject & { servedAs: string })[] {
	const taken = new Set(listed.flatMap((entry) => entry.servedAs ?? []));
	return listed.map((entry) => {
		const servedAs =
			entry.servedAs ?? freeName(DEFAULT_NAMESPACE, projectName(entry.project), taken);
		taken.add(servedAs);
		return { ...entry, servedAs };
	});
}

/** Why a project cannot be kept under this name, or nothing. */
export function nameProblem(
	namespace: string,
	name: string,
	others: ReadonlySet<string>,
): string | undefined {
	for (const [label, part] of [
		["namespace", namespace],
		["name", name],
	]) {
		if (!NAME_PART.test(part)) {
			return `A ${label} is 1 to 64 lowercase letters, digits, - and _, and starts with a letter or digit.`;
		}
	}
	if (others.has(`${namespace}::${name}`)) {
		return `Another project is already ${namespace}::${name}.`;
	}
	return undefined;
}

export interface ProjectRow extends ListedProject {
	servedAs: string;
	instance: ProjectInstance;
}

export interface NamespaceGroup {
	namespace: string;
	/** Whether the engine keeps it; one a project is only meant for is made when it starts. */
	kept: boolean;
	rows: ProjectRow[];
	running: number;
}

/** The rows by namespace, each namespace once and in name order, empty ones too. */
export function byNamespace(rows: ProjectRow[], kept: Namespace[] = []): NamespaceGroup[] {
	const groups = new Map<string, NamespaceGroup>(
		kept.map(({ name }) => [name, { namespace: name, kept: true, rows: [], running: 0 }]),
	);
	for (const row of rows) {
		const { namespace } = splitName(row.servedAs);
		const group = groups.get(namespace) ?? { namespace, kept: false, rows: [], running: 0 };
		group.rows.push(row);
		group.running += row.instance.state === "ready" ? 1 : 0;
		groups.set(namespace, group);
	}
	return [...groups.values()].sort((a, b) => a.namespace.localeCompare(b.namespace));
}

/**
 * The saved project connections as a switcher lists them: under their
 * namespaces, and those that have none yet, such as a connection typed by
 * hand, under a heading that says so.
 */
export function connectionsByNamespace(
	connections: { id: string; name: string; target?: string; runtimeName?: string }[],
): { group: string; items: { value: string; label: string }[] }[] {
	const groups = new Map<string, { value: string; label: string }[]>();
	for (const { id, name, target, runtimeName } of connections) {
		if (target !== "runtime") continue;
		const group = runtimeName ? splitName(runtimeName).namespace : "No namespace";
		groups.set(group, [...(groups.get(group) ?? []), { value: id, label: name }]);
	}
	return [...groups]
		.map(([group, items]) => ({ group, items }))
		.sort((a, b) => a.group.localeCompare(b.group));
}

/** The heading over saved connections that are to no project. */
const OTHERS = "Other connections";

/** Saved connections under their namespaces, then those that are to no project. */
export function projectGroups<
	T extends { id: string; name: string; target?: string; runtimeName?: string },
>(connections: T[]): { group: string; entries: T[] }[] {
	const found = new Map(connections.map((entry) => [entry.id, entry]));
	const projects = connectionsByNamespace(connections).map(({ group, items }) => ({
		group,
		entries: items.flatMap(({ value }) => found.get(value) ?? []),
	}));
	const others = connections.filter((entry) => entry.target !== "runtime");
	return others.length > 0 ? [...projects, { group: OTHERS, entries: others }] : projects;
}

/** Each running engine once, with how many of the projects it serves. */
export function engines(rows: ProjectRow[]): { endpoint: string; projects: number }[] {
	const served = new Map<string, number>();
	for (const { instance } of rows) {
		const endpoint = instance.state === "ready" && instance.engram?.endpoint;
		if (endpoint) served.set(endpoint, (served.get(endpoint) ?? 0) + 1);
	}
	return [...served].map(([endpoint, projects]) => ({ endpoint, projects }));
}

export const projectName = (project: string) =>
	project.replace(/\\/g, "/").split("/").filter(Boolean).at(-1) ?? "Local project";

const notRunning = (project: string): ProjectInstance => ({
	project,
	state: "stopped",
	origin: "connectome",
	detail: "Not running.",
	revision: 0,
});

/**
 * Every project the manager shows, each once: the saved projects, the ones
 * added in this session that are not saved yet, then any other instance the
 * native registry tracks. A listed project always has a row, with its real
 * state; a project with no instance is not running.
 */
export function projectRows(
	saved: ListedProject[],
	added: ListedProject[],
	instances: Record<string, ProjectInstance>,
	namespaces: Namespace[] = [],
): ProjectRow[] {
	const placed = new Map(
		namespaces.flatMap(({ projects }) =>
			projects.map((entry) => [entry.project_root, entry.served_as] as const),
		),
	);
	const listed = new Map<string, ListedProject>();
	for (const entry of [...saved, ...added]) {
		if (!listed.has(entry.project)) listed.set(entry.project, entry);
	}
	for (const { project, state } of Object.values(instances)) {
		if (listed.has(project) || state === "stopped") continue;
		listed.set(project, { project, name: projectName(project) });
	}
	// A project the engine keeps is listed whether or not it was added here.
	for (const project of placed.keys()) {
		if (!listed.has(project)) listed.set(project, { project, name: projectName(project) });
	}
	return nameProjects(
		[...listed.values()].map((entry) => ({
			...entry,
			// What its engine serves or keeps it as is its name, whoever chose it.
			servedAs:
				instances[entry.project]?.engram?.served_as ??
				placed.get(entry.project) ??
				entry.servedAs,
		})),
	).map((entry) => ({
		...entry,
		instance: instances[entry.project] ?? notRunning(entry.project),
	}));
}

/** What one row is doing because of a click on that row. */
export type RowAction = "placing" | "emptying" | "starting" | "stopping" | "removing" | "opening";

export interface RowActivity {
	action?: RowAction;
	/** Why this row's last action failed; cleared when it acts again. */
	error?: string;
}

export type ActivityMap = Record<string, RowActivity>;

export function beginAction(map: ActivityMap, project: string, action: RowAction): ActivityMap {
	return { ...map, [project]: { action } };
}

/** Ends the row's action; an `error` stays on that row. */
export function endAction(map: ActivityMap, project: string, error?: string): ActivityMap {
	const { [project]: _ended, ...rest } = map;
	return error === undefined ? rest : { ...rest, [project]: { error } };
}

/**
 * The one start the person is waiting to be taken to: the project they asked
 * for last, and where they were in the app when they asked.
 */
export interface AwaitedStart {
	project: string;
	from: string;
}

/**
 * Whether a start that just finished opens its project. Only the start asked
 * for last does, and only while the person is still where they asked from.
 * Any other finished start stays in the list as running, with its own Open
 * project button, so several starts never move the person several times.
 */
export function opensWhenStarted(
	awaited: AwaitedStart | undefined,
	project: string,
	location: string,
): boolean {
	return awaited?.project === project && awaited.from === location;
}

export type Control = "hidden" | "enabled" | "disabled";

export interface RowControls {
	open: Control;
	stop: Control;
	start: Control;
	retry: Control;
	dismiss: Control;
	remove: Control;
	/** Why Remove cannot be used right now, in words for the row. */
	removeBlocked?: string;
	/** What Connectome cannot do for this instance yet. */
	limitation?: string;
}

const STARTED_ELSEWHERE =
	"Connectome did not start this instance, so it cannot stop it yet. Stop it where it was started.";

/**
 * What one row offers. It reads only that row: its instance, its own action in
 * flight, and whether its installation is waiting for review.
 */
export function rowControls(
	instance: ProjectInstance,
	activity: RowActivity | undefined,
	reviewing: boolean,
): RowControls {
	const busy = activity?.action !== undefined;
	const when = (shown: boolean): Control => (!shown ? "hidden" : busy ? "disabled" : "enabled");
	const ready = instance.state === "ready" && instance.engram !== undefined;
	const moving = instance.state === "starting" || instance.state === "stopping";
	return {
		open: when(ready),
		stop: when(ready && instance.origin === "connectome"),
		start: when(instance.state === "stopped" && !reviewing),
		retry: when(instance.state === "failed" && !reviewing),
		dismiss: when(instance.state === "failed"),
		remove: busy || moving ? "disabled" : "enabled",
		removeBlocked: moving
			? `Remove is available once this project has finished ${instance.state}.`
			: undefined,
		limitation: ready && instance.origin === "elsewhere" ? STARTED_ELSEWHERE : undefined,
	};
}

/**
 * Exactly what removing a project does, one sentence per effect: its engine,
 * Connectome's own records, and the project's files. A scratch project is the
 * one whose data goes with it.
 */
export function removalStatement(row: ProjectRow, path: string): string[] {
	const { instance, name } = row;
	if (row.scratch) {
		return [
			`"${name}" is a scratch project. It is stopped, and everything in it is deleted for good, with its query tabs.`,
		];
	}
	const running = instance.state === "ready" || instance.state === "starting";
	const engine = !running
		? "No engine is running for this project, so nothing is stopped."
		: instance.origin === "connectome"
			? "The project, which Connectome started, is stopped. Other projects in the same engine keep running."
			: "Its instance was started outside Connectome and keeps running; Connectome cannot stop it yet.";
	return [
		engine,
		`"${name}" is removed from Connectome's project list and its saved connection is deleted.`,
		`Nothing in ${path} is deleted. The project's own files, its .rrflow folder and its data stay where they are, and adding the folder again brings the project back.`,
	];
}
