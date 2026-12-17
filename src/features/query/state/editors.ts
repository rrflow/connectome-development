import { create } from "zustand";
import type { StateSnapshot } from "~/shared/ui/editor/useEditorView";

/** What the Query view's editors hold while the window is open. Nothing here is saved. */
export interface QueryStore {
	/** Each tab's editor, by the tab's id: its text, its cursor and what it can undo. */
	queryState: Record<string, StateSnapshot>;
	/** Whether the open script reads as rrflowQL. */
	isQueryValid: boolean;
	updateQueryState: (tab: string, state: StateSnapshot) => void;
	removeQueryState: (tab: string) => void;
	setQueryValid: (valid: boolean) => void;
}

export const useEditorStore = create<QueryStore>((set) => ({
	queryState: {},
	isQueryValid: true,
	updateQueryState: (tab, state) =>
		set(({ queryState }) => ({ queryState: { ...queryState, [tab]: state } })),
	removeQueryState: (tab) =>
		set(({ queryState: { [tab]: _, ...queryState } }) => ({ queryState })),
	setQueryValid: (isQueryValid) => set({ isQueryValid }),
}));
