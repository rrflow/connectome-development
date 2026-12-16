import { create } from "zustand";
import {
	applyInstance,
	applyStatus,
	firstServed,
	type InstanceMap,
} from "~/rrflow/projects/instances";
import type { EngramStage, InstanceStatus, ProjectInstance, ServedEngram } from "~/shared/types";

/**
 * What the native process reports about the engines it serves. Every engine
 * fact here comes from RRD through the native registry; nothing is kept about
 * a database client in the webview.
 */
export type DatabaseStore = {
	isServing: boolean;
	servePending: boolean;
	/** The engram the native process is serving; null while nothing is served. */
	servedEngram: ServedEngram | null;
	/** Each project's instance, as the native registry last numbered it. */
	instances: InstanceMap;
	/** The serve sequence's boundaries, oldest first, cleared on each start. */
	engramStages: EngramStage[];
	consoleOutput: string[];

	prepareServe: () => void;
	confirmServing: (engram: ServedEngram) => void;
	stopServing: () => void;
	applyInstance: (instance: ProjectInstance) => void;
	applyStatus: (status: InstanceStatus) => void;
	cancelServe: () => void;
	pushStage: (stage: EngramStage) => void;
	pushConsoleLine: (line: string, max: number) => void;
	clearConsole: () => void;
};

export const useDatabaseStore = create<DatabaseStore>((set) => ({
	isServing: false,
	servePending: false,
	servedEngram: null,
	instances: {},
	engramStages: [],
	consoleOutput: [],

	prepareServe: () =>
		set(() => ({
			servePending: true,
			consoleOutput: [],
			engramStages: [],
		})),

	confirmServing: (servedEngram) =>
		set(() => ({
			isServing: true,
			servePending: false,
			servedEngram,
		})),

	stopServing: () =>
		set(() => ({
			isServing: false,
			servePending: false,
			servedEngram: null,
		})),

	applyInstance: (instance) =>
		set((state) => {
			const instances = applyInstance(state.instances, instance);
			const servedEngram = firstServed(instances);
			return { instances, servedEngram, isServing: servedEngram !== null };
		}),

	applyStatus: (status) =>
		set((state) => {
			const instances = applyStatus(state.instances, status);
			const servedEngram = firstServed(instances);
			return { instances, servedEngram, isServing: servedEngram !== null };
		}),

	pushStage: (stage) =>
		set((state) => ({
			engramStages: [...state.engramStages, stage].slice(-128),
		})),

	cancelServe: () =>
		set(() => ({
			servePending: true,
		})),

	pushConsoleLine: (line, max) =>
		set((state) => ({
			consoleOutput: [...state.consoleOutput, line].slice(-max),
		})),

	clearConsole: () =>
		set(() => ({
			consoleOutput: [],
		})),
}));
