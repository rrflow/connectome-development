import { useState } from "react";

/** A list of names each of which is in or out, such as the kinds a graph hides. */
export function useToggleList(): [string[], (name: string) => void, (names: string[]) => void] {
	const [names, setNames] = useState<string[]>([]);
	const toggle = (name: string) =>
		setNames((current) =>
			current.includes(name) ? current.filter((other) => other !== name) : [...current, name],
		);
	return [names, toggle, setNames];
}
