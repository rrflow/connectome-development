import { invoke, isTauri } from "@tauri-apps/api/core";
import { useConfigStore } from "~/config/stores/config";

/**
 * Scratch projects: real projects in a folder of Connectome's own, deleted
 * when they are discarded or Connectome closes. The native side owns the
 * folder and ends what a crash left behind.
 */
const ask = <T>(command: string, request: Record<string, unknown> = {}) =>
	invoke<T>(command, {
		executable: useConfigStore.getState().settings.serving.executable,
		...request,
	});

/** A new, empty folder for one: that of `name`, else the first that is free. */
export const openScratchFolder = (name?: string) => ask<string>("rrd_scratch_open", { name });

/** Stops the scratch project and deletes it with its folder. */
export const discardScratchFolder = (project: string) =>
	ask<void>("rrd_scratch_discard", { project });

/**
 * Ends the scratch projects an earlier Connectome left behind, and forgets the
 * saved connections of all that are gone.
 */
export async function clearScratch() {
	if (!isTauri()) return;
	const kept = new Set((await ask<string[] | null>("rrd_scratch_sweep")) ?? []);
	const { connections, setConnections } = useConfigStore.getState();
	const left = connections.filter(
		({ runtimeScratch, runtimeProject }) => !runtimeScratch || kept.has(runtimeProject ?? ""),
	);
	if (left.length !== connections.length) setConnections(left);
}
