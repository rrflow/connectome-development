import { useCallback, useRef } from "react";

/**
 * A function that stays the same between renders and always runs the latest
 * `callback`, for handlers given to what is made once.
 */
// biome-ignore lint/suspicious/noExplicitAny: any function is taken, and keeps its own type
export function useStable<F extends (...values: any[]) => any>(callback: F): F {
	const latest = useRef(callback);
	latest.current = callback;
	return useCallback(((...values) => latest.current(...values)) as F, []);
}
