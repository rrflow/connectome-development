import { createContext, useContext, useEffect } from "react";

/** What a guide step can wait for. `scripts/check-guides.mjs` holds guides to these. */
export type GuideSignal = "record-selected" | "depth-details" | "scope-around";

/**
 * How the controls a guide points at tell the running guide what the person
 * did. The guide engine provides it; a control only reports.
 */
export interface GuideSignals {
	signal: (name: GuideSignal) => void;
	/** What the current step is waiting for. */
	waiting: GuideSignal | null;
}

export const GuideSignalContext = createContext<GuideSignals | null>(null);

/** Tells a running guide that the person really did something. */
export function useGuideSignal() {
	return useContext(GuideSignalContext)?.signal;
}

/**
 * Ends a step on a state, not an event. The person can reach that state before the
 * step begins, and then no control could produce the event the step waits for.
 */
export function useGuideState(name: GuideSignal, holds: boolean) {
	const host = useContext(GuideSignalContext);
	const waiting = host?.waiting === name;
	const signal = host?.signal;

	useEffect(() => {
		if (waiting && holds) signal?.(name);
	}, [waiting, holds, signal, name]);
}
