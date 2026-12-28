import { createContext } from "react";

export interface InspectorHost {
	target: HTMLElement | null;
	/** Tells the window a view has something to inspect; returns how to withdraw it. */
	present: () => () => void;
	close: () => void;
}

export const InspectorContext = createContext<InspectorHost | null>(null);
