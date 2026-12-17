import { useLayoutEffect } from "react";
import { useStable } from "./useStable";

type Listener<T> = (value: T) => void;

/** Something that happens in this window, heard by whatever is on screen then. */
export interface EventBus<T> {
	listen: (listener: Listener<T>) => () => void;
	dispatch: Listener<T>;
}

export function createEventBus<T>(): EventBus<T> {
	const listeners = new Set<Listener<T>>();
	return {
		listen: (listener) => {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		dispatch: (value) => {
			for (const listener of [...listeners]) listener(value);
		},
	};
}

/** Hears an event for as long as the component is on screen. */
export function useEventSubscription<T>(bus: EventBus<T>, callback: Listener<T>) {
	const heard = useStable(callback);
	useLayoutEffect(() => bus.listen(heard), [bus]);
}
