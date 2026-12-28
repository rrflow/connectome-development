import { invoke, isTauri } from "@tauri-apps/api/core";
import { useConfigStore } from "~/config/stores/config";
import type { Namespace } from "~/rrflow/projects/served";

/**
 * The namespaces the engine keeps. Connectome holds no list of its own: every
 * read and change is the engine's `rrflow namespace` command, run by the
 * native side with the engine the Serving settings select.
 */
export const NAMESPACES_QUERY_KEY = ["namespaces"] as const;

const ask = <T>(command: string, request: Record<string, string> = {}) =>
	invoke<T>(command, {
		executable: useConfigStore.getState().settings.serving.executable,
		...request,
	});

/** Every namespace, empty ones included. A browser has no local engine to ask. */
export const listNamespaces = (): Promise<Namespace[]> =>
	isTauri() ? ask("rrd_namespaces") : Promise.resolve([]);

export const createNamespace = (name: string) => ask<void>("rrd_namespace_create", { name });

/** Refused by the engine while the namespace holds a project. */
export const dropNamespace = (name: string) => ask<void>("rrd_namespace_drop", { name });

export const placeProject = (project: string, servedAs: string) =>
	ask<void>("rrd_namespace_place", { project, servedAs });

export const releaseProject = (project: string) => ask<void>("rrd_namespace_release", { project });
