import { create } from "zustand";
import type { RecordReference } from "~/rrflow/client/references";

interface Inspection {
	/** The record the inspector shows, if any. */
	target: RecordReference | null;
	/** When it was last opened: opening the same record again shows it again. */
	opened: number;
	open: (target: RecordReference) => void;
	close: () => void;
}

/** Which record the Query view shows in the window's inspector. */
export const useInspection = create<Inspection>((set) => ({
	target: null,
	opened: 0,
	open: (target) => set({ target, opened: Date.now() }),
	close: () => set({ target: null }),
}));
