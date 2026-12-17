import { create } from "zustand";
import {
	applyInstance,
	applyStatus,
	firstServed,
	type InstanceMap,
} from "~/rrflow/projects/instances";
import type {
	EngramStage,
	InstanceStatus,
	ProjectInstance,
	ServedEngram,
} from "~/rrflow/projects/served";

/** Steps of serving that are kept, over every project's start. */
const STAGES_KEPT = 128;

/** What the native process says about the engines it serves. Nothing here is saved. */
interface ServingState {
	/** The engram the native process is serving; null while nothing is served. */
	servedEngram: ServedEngram | null;
	/** Each project's instance, as the native registry last numbered it. */
	instances: InstanceMap;
	/** The steps of serving that were reached, oldest first. */
	engramStages: EngramStage[];
	consoleOutput: string[];
}

interface ServingActions {
	confirmServing: (engram: ServedEngram) => void;
	applyInstance: (instance: ProjectInstance) => void;
	applyStatus: (status: InstanceStatus) => void;
	pushStage: (stage: EngramStage) => void;
	pushConsoleLine: (line: string, max: number) => void;
	clearConsole: () => void;
}

const withInstances = (instances: InstanceMap) => ({
	instances,
	servedEngram: firstServed(instances),
});

export const useServingStore = create<ServingState & ServingActions>((set) => ({
	servedEngram: null,
	instances: {},
	engramStages: [],
	consoleOutput: [],

	confirmServing: (servedEngram) => set({ servedEngram }),
	applyInstance: (instance) =>
		set(({ instances }) => withInstances(applyInstance(instances, instance))),
	applyStatus: (status) => set(({ instances }) => withInstances(applyStatus(instances, status))),
	pushStage: (stage) =>
		set(({ engramStages }) => ({ engramStages: [...engramStages, stage].slice(-STAGES_KEPT) })),
	pushConsoleLine: (line, max) =>
		set(({ consoleOutput }) => ({ consoleOutput: [...consoleOutput, line].slice(-max) })),
	clearConsole: () => set({ consoleOutput: [] }),
}));

/** Whether any engine of this computer is being served. */
export const useIsServing = () => useServingStore(({ servedEngram }) => servedEngram !== null);
