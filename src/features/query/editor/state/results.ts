import { create } from "zustand";
import type { RrdQueryProgramResult, RrdQueryRowView, RrdQueryView } from "~/rrflow/session";

/** One query of a script, as sent and as answered. */
export interface QueryRun {
	/** The query as the engine was sent it. */
	query: string;
	/** Where it starts in the editor's script. */
	from: number;
	/** From sending the query to holding its answer, measured in this window. */
	roundTripMs: number;
	result: RrdQueryView | null;
	/** What a transaction program did: it has no rows. */
	program?: RrdQueryProgramResult;
	/** Why it has no result: the engine's words, and where in the script, when it named a place. */
	refusal: { reason: string; offset: number | null } | null;
}

export type LiveAction = "added" | "updated" | "removed" | "ended";

/** One thing a followed query reported. */
export interface LiveMessage {
	id: string;
	at: number;
	/** Which of the script's queries reported it, counted from one. */
	query: number;
	handle: string;
	action: LiveAction;
	row?: RrdQueryRowView;
	before?: RrdQueryRowView;
	/** Why it ended, when it ended on a failure. */
	message?: string | null;
}

export interface LiveState {
	handles: string[];
	messages: LiveMessage[];
}

/** The most messages a tab keeps; the oldest go first. */
export const MAX_LIVE_MESSAGES = 500;

interface QueryResults {
	runs: Record<string, QueryRun[]>;
	running: Record<string, boolean>;
	live: Record<string, LiveState>;
	setRuns: (tab: string, runs: QueryRun[]) => void;
	setRunning: (tab: string, running: boolean) => void;
	startLive: (tab: string, handles: string[]) => void;
	pushLive: (tab: string, message: LiveMessage) => void;
	endLive: (tab: string, handle: string) => void;
	clear: (tab: string) => void;
}

const NO_LIVE: LiveState = { handles: [], messages: [] };

/** What each tab's last run returned, and what its followed queries report. */
export const useQueryResults = create<QueryResults>((set) => ({
	runs: {},
	running: {},
	live: {},
	setRuns: (tab, runs) => set((state) => ({ runs: { ...state.runs, [tab]: runs } })),
	setRunning: (tab, running) =>
		set((state) => ({ running: { ...state.running, [tab]: running } })),
	startLive: (tab, handles) =>
		set((state) => ({ live: { ...state.live, [tab]: { handles, messages: [] } } })),
	pushLive: (tab, message) =>
		set((state) => {
			const current = state.live[tab] ?? NO_LIVE;
			const messages = [message, ...current.messages].slice(0, MAX_LIVE_MESSAGES);
			return { live: { ...state.live, [tab]: { ...current, messages } } };
		}),
	endLive: (tab, handle) =>
		set((state) => {
			const current = state.live[tab] ?? NO_LIVE;
			const handles = current.handles.filter((open) => open !== handle);
			return { live: { ...state.live, [tab]: { ...current, handles } } };
		}),
	clear: (tab) =>
		set((state) => {
			const { [tab]: _runs, ...runs } = state.runs;
			const { [tab]: _live, ...live } = state.live;
			return { runs, live };
		}),
}));

/** Whether a tab follows a query now. */
export function useIsLive(tab: string): boolean {
	return useQueryResults((state) => (state.live[tab]?.handles.length ?? 0) > 0);
}

/** Which tabs follow a query now. */
export function useLiveTabs(): Set<string> {
	const live = useQueryResults((state) => state.live);
	return new Set(
		Object.entries(live)
			.filter(([, state]) => state.handles.length > 0)
			.map(([tab]) => tab),
	);
}
